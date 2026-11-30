import { Page, PageQuery } from '@/src/shared/domain/pagination';
import { UserModel } from '../user.model';

export interface FindUserOptions {
  withPassword?: boolean;
}

// Port: an abstract class (not an interface) so it doubles as the Nest DI token
export abstract class UserRepository {
  abstract create(user: UserModel): Promise<UserModel>;
  abstract update(user: UserModel): Promise<UserModel>;
  /** Soft delete */
  abstract delete(id: string): Promise<void>;
  abstract findById(id: string): Promise<UserModel | null>;
  abstract findByEmail(email: string, options?: FindUserOptions): Promise<UserModel | null>;
  abstract findAll(query: PageQuery): Promise<Page<UserModel>>;
}
