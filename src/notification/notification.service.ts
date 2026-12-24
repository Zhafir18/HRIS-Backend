import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Notification } from '../entity/notification.entity';
import { NotificationGateway } from './notification.gateway';

@Injectable()
export class NotificationService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    private readonly notificationGateway: NotificationGateway,
  ) {}

  async create(user_id: string, title: string, message: string): Promise<Notification> {
    const notification = this.notificationRepository.create({
      user_id,
      title,
      message,
      is_read: false,
    });
    const savedNotification = await this.notificationRepository.save(notification);
    
    // Push notification to user via WebSocket
    this.notificationGateway.sendToUser(user_id, savedNotification);
    
    return savedNotification;
  }

  /** The same message for many people. */
  async createMany(userIds: string[], title: string, message: string): Promise<void> {
    // In parts, because Postgres limits the number of values in one statement.
    for (let i = 0; i < userIds.length; i += 1000) {
      const part = userIds.slice(i, i + 1000);
      this.push(await this.insert(this.notificationRepository.manager, part, title, message));
    }
  }

  /** Saves without telling the clients. In a transaction, call push() after it is committed. */
  async insert(manager: EntityManager, userIds: string[], title: string, message: string): Promise<Notification[]> {
    const notifications = userIds.map((user_id) =>
      manager.create(Notification, { user_id, title, message, is_read: false }),
    );
    // Also fills in the generated ids and dates, which the clients need.
    await manager.insert(Notification, notifications);
    return notifications;
  }

  push(notifications: Notification[]): void {
    for (const notification of notifications) {
      this.notificationGateway.sendToUser(notification.user_id, notification);
    }
  }

  async findMyNotifications(user_id: string): Promise<Notification[]> {
    return this.notificationRepository.find({
      where: { user_id },
      order: { created_at: 'DESC' },
      take: 50,
    });
  }

  async countUnread(user_id: string): Promise<number> {
    return this.notificationRepository.count({
      where: { user_id, is_read: false },
    });
  }

  async markAsRead(id: string, user_id: string): Promise<Notification> {
    const notification = await this.notificationRepository.findOne({
      where: { id, user_id },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found or unauthorized');
    }

    notification.is_read = true;
    return this.notificationRepository.save(notification);
  }

  async markAllAsRead(user_id: string): Promise<void> {
    await this.notificationRepository.update(
      { user_id, is_read: false },
      { is_read: true },
    );
  }
}
