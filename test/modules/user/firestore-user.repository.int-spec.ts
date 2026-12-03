import { Test, TestingModule } from '@nestjs/testing';
import { Firestore } from 'firebase-admin/firestore';
import { FirestoreModule } from '@/src/shared/infrastructure/firestore/firestore.module';
import { UserRepository } from '@/src/modules/user/domain/repositories/user.repository';
import { FirestoreUserRepository } from '@/src/modules/user/infrastructure/persistence/repositories/firestore-user.repository';
import { TestIntegrationUtils } from '../../utils/test-integration.utils';
import { describeUserRepositoryContract } from './user-repository.contract';

let moduleRef: TestingModule;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({
    imports: [FirestoreModule],
    providers: [{ provide: UserRepository, useClass: FirestoreUserRepository }],
  }).compile();
});

afterAll(async () => {
  await moduleRef.get(Firestore).terminate();
  await moduleRef.close();
});

describeUserRepositoryContract('Firestore', () => ({
  repository: moduleRef.get(UserRepository),
  clear: () => TestIntegrationUtils.clearFirestore(),
}));
