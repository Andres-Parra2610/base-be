import { UserModel } from '@/src/modules/user/domain/user.model';
import { UserRepository } from '@/src/modules/user/domain/repositories/user.repository';
import { FindUserByEmailUseCase } from '@/src/modules/user/application/find-user-by-email.use-case';

// Emails are case-insensitive: Ana@Test.com and ana@test.com are the same account
describe('user email', () => {
  it('is stored lowercase and trimmed', () => {
    const user = new UserModel({ id: 'id', fullName: 'Ana Perez', email: '  Ana.Perez@Test.COM ' });

    expect(user.email).toBe('ana.perez@test.com');
  });

  it('stays normalized after an update', () => {
    const user = new UserModel({ id: 'id', fullName: 'Ana Perez', email: 'ana@test.com' });

    expect(user.cloneWith({ email: 'NEW@Test.com' }).email).toBe('new@test.com');
  });

  it('is searched normalized (login with any casing finds the user)', async () => {
    const findByEmail = jest.fn().mockResolvedValue(null);
    const useCase = new FindUserByEmailUseCase({ findByEmail } as unknown as UserRepository);

    await useCase.execute(' ANA@Test.com', { withPassword: true });

    expect(findByEmail).toHaveBeenCalledWith('ana@test.com', { withPassword: true });
  });
});
