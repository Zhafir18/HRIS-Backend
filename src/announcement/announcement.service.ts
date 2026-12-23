import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, IsNull, Not, Repository } from 'typeorm';
import { PageQueryDto, PaginatedResult } from 'src/common/pagination.dto';
import { Announcement } from 'src/entity/announcement.entity';
import { Department } from 'src/entity/department.entity';
import { Users } from 'src/entity/users.entity';
import { NotificationService } from 'src/notification/notification.service';
import { CreateAnnouncementDto } from './announcement.dto';

const toView = ({ id, title, body, created_at, department, author }: Announcement) => ({
  id,
  title,
  body,
  created_at,
  department: department ? { id: department.id, name: department.name } : null,
  author: { id: author.id, username: author.username },
});

@Injectable()
export class AnnouncementService {
  private readonly logger = new Logger(AnnouncementService.name);

  constructor(
    @InjectRepository(Announcement)
    private readonly announcements: Repository<Announcement>,
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
    @InjectRepository(Users)
    private readonly users: Repository<Users>,
    private readonly notifications: NotificationService,
  ) {}

  async create(authorId: string, { title, body, department_id = null }: CreateAnnouncementDto) {
    if (department_id && !(await this.departments.existsBy({ id: department_id }))) {
      throw new BadRequestException('This department does not exist');
    }
    const { id } = await this.announcements.save(
      this.announcements.create({ title, body, department_id, created_by: authorId }),
    );
    await this.notifyReaders(authorId, title, department_id);
    return toView(await this.announcements.findOneOrFail({ where: { id }, relations: ['department', 'author'] }));
  }

  findAll(query: PageQueryDto) {
    return this.list({}, query);
  }

  /** For everyone, or for the department of the reader. */
  findMine(departmentId: string | null | undefined, query: PageQueryDto) {
    return this.list(
      [{ department_id: IsNull() }, ...(departmentId ? [{ department_id: departmentId }] : [])],
      query,
    );
  }

  async remove(id: string): Promise<void> {
    const { affected } = await this.announcements.delete(id);
    if (!affected) throw new NotFoundException('Announcement not found');
  }

  private async list(
    where: FindOptionsWhere<Announcement> | FindOptionsWhere<Announcement>[],
    { page, limit }: PageQueryDto,
  ): Promise<PaginatedResult<ReturnType<typeof toView>>> {
    const [rows, total] = await this.announcements.findAndCount({
      where,
      relations: ['department', 'author'],
      order: { created_at: 'DESC', id: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data: rows.map(toView), total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  // The announcement is already saved, so a failed notification must not fail it.
  private async notifyReaders(authorId: string, title: string, department_id: string | null): Promise<void> {
    try {
      const readers = await this.users.find({
        select: { id: true },
        where: { id: Not(authorId), deleted_at: IsNull(), ...(department_id ? { department_id } : {}) },
      });
      await this.notifications.createMany(readers.map(({ id }) => id), 'New announcement', title);
    } catch (error) {
      this.logger.warn(`Could not notify: ${error instanceof Error ? error.message : error}`);
    }
  }
}
