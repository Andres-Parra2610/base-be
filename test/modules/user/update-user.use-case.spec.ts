import { NotFoundError } from '@/src/shared/application/errors';
import { DomainError } from '@/src/shared/domain/domain.error';
import { comparePassword } from '@/src/shared/utils/hash-password';
import { UserModel } from '@/src/modules/user/domain/user.model';
import { UserRepository } from '@/src/modules/user/domain/repositories/user.repository';
import { FindUserByIdUseCase } from '@/src/modules/user/application/find-user-by-id.use-case';
import { UpdateUserUseCase } from '@/src/modules/user/application/update-user.use-case';

// Use cases depend only on ports, so they are tested with plain objects: no Nest, no database
describe('UpdateUserUseCase', () => {
  const existingUser = new UserModel({
    id: '9fd7314a-36dd-4f46-9550-39280b774f95',
    fullName: 'Ana Perez',
    email: 'ana@test.com',
    password: 'old-hash',
  });

  let userRepository: jest.Mocked<Pick<UserRepository, 'findById' | 'update'>>;
  let useCase: UpdateUserUseCase;

  beforeEach(() => {
    userRepository = {
      findById: jest.fn().mockResolvedValue(existingUser),
      update: jest.fn((user: UserModel) => Promise.resolve(user)),
    };
    const repository = userRepository as unknown as UserRepository;
    useCase = new UpdateUserUseCase(repository, new FindUserByIdUseCase(repository));
  });

  it('throws NotFoundError when the user does not exist', async () => {
    userRepository.findById.mockResolvedValueOnce(null);

    await expect(useCase.execute(existingUser.id, { fullName: 'Nuevo Nombre' })).rejects.toThrow(
      NotFoundError,
    );
    expect(userRepository.update).not.toHaveBeenCalled();
  });

  it('updates the given fields and keeps the rest', async () => {
    const updated = await useCase.execute(existingUser.id, { fullName: 'Ana Gomez' });

    expect(updated.fullName).toBe('Ana Gomez');
    expect(updated.email).toBe(existingUser.email);
    expect(updated.password).toBe('old-hash');
    expect(userRepository.update).toHaveBeenCalledWith(updated);
  });

  it('hashes a new password', async () => {
    const updated = await useCase.execute(existingUser.id, { password: 'new-secret' });

    expect(updated.password).not.toBe('new-secret');
    expect(await comparePassword('new-secret', updated.password!)).toBe(true);
  });

  it('rejects a password that breaks the domain rules', async () => {
    await expect(useCase.execute(existingUser.id, { password: '123' })).rejects.toThrow(
      DomainError,
    );
    expect(userRepository.update).not.toHaveBeenCalled();
  });

  it('rejects an invalid email through the domain model', async () => {
    await expect(useCase.execute(existingUser.id, { email: 'not-an-email' })).rejects.toThrow(
      DomainError,
    );
  });
});
