import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class InitialSchema1700000000000 implements MigrationInterface {
  name = 'InitialSchema1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create users table
    await queryRunner.createTable(
      new Table({
        name: 'users',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
          },
          {
            name: 'email',
            type: 'varchar',
            length: '255',
            isUnique: true,
            isNullable: false,
          },
          {
            name: 'created_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
          {
            name: 'updated_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
        ],
      }),
      true
    );

    // Create calendar_events table
    await queryRunner.createTable(
      new Table({
        name: 'calendar_events',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
          },
          {
            name: 'user_id',
            type: 'uuid',
            isNullable: false,
          },
          {
            name: 'title',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'date',
            type: 'date',
            isNullable: false,
          },
          {
            name: 'country_code',
            type: 'varchar',
            length: '2',
            isNullable: false,
          },
          {
            name: 'holiday_type',
            type: 'varchar',
            length: '100',
            isNullable: false,
          },
          {
            name: 'created_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
          {
            name: 'updated_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
        ],
        foreignKeys: [
          {
            columnNames: ['user_id'],
            referencedTableName: 'users',
            referencedColumnNames: ['id'],
            onDelete: 'CASCADE',
          },
        ],
      }),
      true
    );

    // Create indexes for better query performance
    await queryRunner.query(`
      CREATE INDEX "IDX_calendar_events_user_id" ON "calendar_events" ("user_id");
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_calendar_events_date" ON "calendar_events" ("date");
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_calendar_events_country_code" ON "calendar_events" ("country_code");
    `);

    // Create composite index for user events by date
    await queryRunner.query(`
      CREATE INDEX "IDX_calendar_events_user_date" ON "calendar_events" ("user_id", "date");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop indexes first
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_calendar_events_user_date";`
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_calendar_events_country_code";`
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_calendar_events_date";`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_calendar_events_user_id";`
    );

    // Drop tables
    await queryRunner.dropTable('calendar_events');
    await queryRunner.dropTable('users');
  }
}
