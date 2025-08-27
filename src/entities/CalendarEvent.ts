import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { User } from './User';

/**
 * CalendarEvent entity representing holiday events in user calendars
 * Each event belongs to a specific user and represents a national holiday
 */
@Entity('calendar_events')
@Index(['userId', 'date']) // Composite index for efficient queries by user and date
@Index(['countryCode', 'date']) // Index for queries by country and date
export class CalendarEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ length: 2, name: 'country_code' })
  countryCode: string;

  @Column({ length: 100, name: 'holiday_type' })
  holidayType: string;

  @ManyToOne(() => User, user => user.calendarEvents, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @CreateDateColumn({
    type: 'timestamp',
    name: 'created_at',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt: Date;

  @UpdateDateColumn({
    type: 'timestamp',
    name: 'updated_at',
    default: () => 'CURRENT_TIMESTAMP',
  })
  updatedAt: Date;
}
