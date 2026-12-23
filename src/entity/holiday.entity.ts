import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('holiday')
export class Holiday {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date', unique: true })
  date: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;
}
