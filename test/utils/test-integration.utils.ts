import { DataSource } from 'typeorm';
import { Test } from '@nestjs/testing';
import { APP_MODULES } from '@/src/modules';
import { env } from '@/src/config/env';

export class TestIntegrationUtils {
  static async createTestingModule() {
    return Test.createTestingModule({
      imports: [...APP_MODULES],
    }).compile();
  }

  static async clearDatabase(dataSource: DataSource) {
    const entities = dataSource.entityMetadatas;
    for (const entity of entities) {
      const repository = dataSource.getRepository(entity.name);
      await repository.query(`TRUNCATE TABLE "${entity.tableName}" CASCADE;`);
    }
  }

  /** Deletes every document in the Firestore EMULATOR (refuses to run against a real project) */
  static async clearFirestore() {
    const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
    if (!emulatorHost)
      throw new Error('FIRESTORE_EMULATOR_HOST is not set: refusing to clear Firestore');
    const url = `http://${emulatorHost}/emulator/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;
    const response = await fetch(url, { method: 'DELETE' });
    if (!response.ok) throw new Error(`Could not clear the Firestore emulator: ${response.status}`);
  }
}
