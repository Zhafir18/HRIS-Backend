import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { IsNull, Repository } from 'typeorm';
import { Attendance, AttendanceStatus, WorkMode } from 'src/entity/attendance.entity';
import { Users } from 'src/entity/users.entity';
import { Office } from 'src/entity/office.entity';
import { containsPattern } from 'src/common/like';
import { PaginatedResult } from 'src/common/pagination.dto';
import { wibDate, wibDayOf, wibDayRange, wibRange } from 'src/common/wib-time';
import { isLate } from 'src/work-schedule/schedule';
import { WorkScheduleService } from 'src/work-schedule/work-schedule.service';
import { CheckOutDto } from './dto/check-out.dto';
import * as fs from 'fs';
import * as path from 'path';

type PhotoStorage = 'disk' | 'database';

const PHOTO_ASSET_PREFIX = '/assets/face_recognition/';
const MAX_PHOTO_BYTES = 1_500_000;
const DEFAULT_PHOTO_MIME = 'data:image/jpeg;base64,';
const ALLOWED_DATA_URL = /^data:image\/(jpeg|png|webp);base64,/i;
const BASE64_PAYLOAD = /^[A-Za-z0-9+/]+={0,2}$/;

@Injectable()
export class AttendanceService {
  private readonly photoStorage: PhotoStorage;

  constructor(
    @InjectRepository(Attendance)
    private readonly attendanceRepository: Repository<Attendance>,
    @InjectRepository(Office)
    private readonly officeRepository: Repository<Office>,
    private readonly configService: ConfigService,
    private readonly schedules: WorkScheduleService,
  ) {
    const rawStorage = (this.configService.get<string>('PHOTO_STORAGE') || 'disk')
      .trim()
      .toLowerCase();
    if (rawStorage === 'disk' || rawStorage === 'database') {
      this.photoStorage = rawStorage;
    } else {
      console.warn(
        `PHOTO_STORAGE "${rawStorage}" tidak dikenal, memakai "disk".`,
      );
      this.photoStorage = 'disk';
    }
  }

  /**
   * Nilai data URL (mode database) dan URL http(s) dikembalikan apa adanya;
   * hanya nama file lama yang diubah menjadi path /assets/face_recognition/.
   */
  private toPublicPhoto(value: string): string {
    if (value.startsWith('data:') || /^https?:\/\//i.test(value)) {
      return value;
    }
    return `${PHOTO_ASSET_PREFIX}${value}`;
  }

  private withPublicPhotos(attendance: Attendance): Attendance {
    if (attendance.face_recognition) {
      attendance.face_recognition = this.toPublicPhoto(attendance.face_recognition);
    }
    if (attendance.check_out_photo) {
      attendance.check_out_photo = this.toPublicPhoto(attendance.check_out_photo);
    }
    return attendance;
  }

  /**
   * Normalisasi foto inline (base64 / data URL) untuk mode PHOTO_STORAGE=database.
   */
  private normalizeInlinePhoto(input: string): string {
    const value = input.trim();
    if (!value) {
      throw new BadRequestException('Foto absensi kosong');
    }

    let dataUrl = value;
    if (!value.startsWith('data:')) {
      dataUrl = `${DEFAULT_PHOTO_MIME}${value}`;
    } else if (!ALLOWED_DATA_URL.test(value)) {
      throw new BadRequestException(
        'Format foto tidak didukung (gunakan JPEG, PNG, atau WebP base64)',
      );
    }

    const payload = dataUrl
      .slice(dataUrl.indexOf(',') + 1)
      .replace(/\s+/g, '');
    if (payload !== dataUrl.slice(dataUrl.indexOf(',') + 1)) {
      dataUrl = dataUrl.slice(0, dataUrl.indexOf(',') + 1) + payload;
    }
    const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
    const size = Math.floor((payload.length * 3) / 4) - padding;

    if (size > MAX_PHOTO_BYTES) {
      throw new BadRequestException('Foto absensi terlalu besar (maks 1.5 MB)');
    }
    if (!BASE64_PAYLOAD.test(payload)) {
      throw new BadRequestException('Format foto tidak valid');
    }

    return dataUrl;
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371e3; // metres
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // in metres
  }

  findAll(
    userId?: string,
    page: number = 1,
    limit: number = 10,
  ): Promise<PaginatedResult<Attendance>> {
    return this.findFiltered({}, userId, page, limit);
  }

  /** Pass an ownerId to hide records that belong to someone else. */
  async findOne(id: string, ownerId?: string): Promise<Attendance> {
    const attendance = await this.attendanceRepository.findOne({
      where: ownerId ? { id, user_id: ownerId } : { id },
      relations: ['user'],
    });

    if (!attendance) {
      throw new NotFoundException(`Attendance with id ${id} not found`);
    }

    return this.withPublicPhotos(attendance);
  }

  private async savePhotoToDisk(
    user_id: string,
    faceRecognition: string,
  ): Promise<string> {
    const base64Data = faceRecognition.replace(
      /^data:image\/\w+;base64,/,
      '',
    );

    const fileName = `attendance_${user_id}_${Date.now()}.png`;
    const uploadDir = path.join(process.cwd(), 'assets', 'face_recognition');

    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const filePath = path.join(uploadDir, fileName);
    fs.writeFileSync(filePath, base64Data, 'base64');

    return fileName;
  }

  /** The record of someone's WIB day. */
  private findOfDay(records: Repository<Attendance>, user_id: string, instant: Date): Promise<Attendance | null> {
    return records
      .createQueryBuilder('attendance')
      .where('attendance.user_id = :user_id', { user_id })
      .andWhere(
        'attendance.log_in_time BETWEEN :start AND :end',
        wibDayRange(wibDate(instant)),
      )
      .getOne();
  }

  async checkIn(user_id: string, data: Partial<Attendance>): Promise<Attendance> {
    const now = new Date();

    const requireNoCheckIn = async (records: Repository<Attendance>) => {
      if (await this.findOfDay(records, user_id, now)) {
        throw new BadRequestException('User sudah check-in hari ini');
      }
    };
    // Checked again under the lock below; this one avoids storing a photo for nothing.
    await requireNoCheckIn(this.attendanceRepository);

    let work_mode = WorkMode.WFH;
    if (data.latitude && data.longitude) {
      const offices = await this.officeRepository.find();
      for (const office of offices) {
        const distance = this.calculateDistance(
          Number(data.latitude),
          Number(data.longitude),
          Number(office.latitude),
          Number(office.longitude),
        );
        if (distance <= office.radius) {
          work_mode = WorkMode.WFO;
          break;
        }
      }
    }

    if (data.face_recognition && typeof data.face_recognition === 'string') {
      if (this.photoStorage === 'database') {
        data.face_recognition = this.normalizeInlinePhoto(data.face_recognition);
      } else {
        data.face_recognition = await this.savePhotoToDisk(
          user_id,
          data.face_recognition,
        );
      }
    }

    const newData = this.attendanceRepository.create({
      ...data,
      user_id,
      log_in_time: now,
      work_mode,
      created_at: now,
      updated_at: now,
    });

    const saved = await this.attendanceRepository.manager.transaction(async (manager) => {
      // Locking the employee makes simultaneous check-ins wait, so only the first is saved.
      await manager.findOne(Users, { where: { id: user_id }, lock: { mode: 'pessimistic_write' } });
      await requireNoCheckIn(manager.getRepository(Attendance));
      const schedule = await this.schedules.forDateLocked(wibDate(now), manager);
      newData.status = isLate(now, schedule) ? AttendanceStatus.TELAT : AttendanceStatus.TIDAK_TELAT;
      return manager.save(newData);
    });
    return this.withPublicPhotos(saved);
  }

  async checkOut(
    user_id: string,
    data?: CheckOutDto,
  ): Promise<Attendance> {
    const now = new Date();

    const attendance = await this.findOfDay(this.attendanceRepository, user_id, now);

    if (!attendance) {
      throw new NotFoundException('User belum check-in hari ini');
    }

    if (attendance.log_out_time) {
      throw new BadRequestException('User sudah check-out');
    }

    // Kept apart from the check-in place and photo, which stay as they were.
    const changes: Partial<Attendance> = { log_out_time: now, updated_at: now };
    if (data?.latitude != null && data?.longitude != null) {
      changes.check_out_latitude = Number(data.latitude);
      changes.check_out_longitude = Number(data.longitude);
    }
    if (typeof data?.location === 'string' && data.location.trim()) {
      changes.check_out_location = data.location.slice(0, 100);
    }
    if (typeof data?.face_recognition === 'string' && data.face_recognition) {
      changes.check_out_photo =
        this.photoStorage === 'database'
          ? this.normalizeInlinePhoto(data.face_recognition)
          : await this.savePhotoToDisk(user_id, data.face_recognition);
    }

    // Only these columns, and only while there is no check-out: the row may have changed
    // since it was read, by another check-out or by new work hours.
    const own = { id: attendance.id };
    const { affected } = await this.attendanceRepository.update({ ...own, log_out_time: IsNull() }, changes);
    if (!affected) throw new BadRequestException('User sudah check-out');
    return this.withPublicPhotos(await this.attendanceRepository.findOneByOrFail(own));
  }

  async findFiltered(
    query: {
      search?: string;
      department_id?: string;
      work_mode?: string;
      username?: string;
      userId?: string;
      user_id?: string;
      status?: string;
      startDate?: string;
      endDate?: string;
      date?: string;
    },
    userId?: string,
    page: number = 1,
    limit: number = 10,
  ): Promise<PaginatedResult<Attendance>> {
    const skip = (page - 1) * limit;

    const qb = this.attendanceRepository
      .createQueryBuilder('attendance')
      .leftJoinAndSelect('attendance.user', 'user');

    if (userId) {
      qb.andWhere('attendance.user_id = :userId', { userId });
    }

    if (query.search) {
      qb.andWhere('(user.username ILIKE :search OR user.email ILIKE :search)', {
        search: containsPattern(query.search),
      });
    }

    if (query.department_id) {
      qb.andWhere('user.department_id = :department_id', { department_id: query.department_id });
    }

    if (query.work_mode) {
      qb.andWhere('attendance.work_mode = :work_mode', { work_mode: query.work_mode });
    }

    if (query.username) {
      qb.andWhere('user.username LIKE :username', {
        username: `%${query.username}%`,
      });
    }

    const filterUserId = query.userId || query.user_id;
    if (filterUserId) {
      qb.andWhere('attendance.user_id = :filterUserId', {
        filterUserId,
      });
    }

    if (query.status) {
      qb.andWhere('attendance.status = :status', {
        status: query.status,
      });
    }

    if (query.startDate && query.endDate) {
      qb.andWhere(
        'attendance.log_in_time BETWEEN :start AND :end',
        wibRange(query.startDate, query.endDate),
      );
    } else {
      const filterDate = query.startDate || query.date;
      if (filterDate) {
        qb.andWhere(
          'attendance.log_in_time BETWEEN :start AND :end',
          wibDayOf(filterDate),
        );
      }
    }

    const [data, total] = await qb
      .orderBy('attendance.log_in_time', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: data.map((item) => this.withPublicPhotos(item)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
