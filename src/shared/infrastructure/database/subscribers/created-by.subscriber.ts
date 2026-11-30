import { EntitySubscriberInterface, EventSubscriber, InsertEvent, UpdateEvent } from 'typeorm';
import { ClsServiceManager } from 'nestjs-cls';
import { BaseEntity } from '../base.entity';
import { AUTH_USER_CONTEXT_KEY, AuthUser } from '@/src/shared/domain/auth-user';

@EventSubscriber()
export class CreatedBySubscriber implements EntitySubscriberInterface {
  listenTo() {
    return BaseEntity;
  }

  beforeInsert(event: InsertEvent<BaseEntity>) {
    const user = this.getUser();
    if (user && event && event.entity) {
      event.entity.createdBy = user.id;
      event.entity.updatedBy = user.id;
    }
  }

  beforeUpdate(event: UpdateEvent<BaseEntity>) {
    const user = this.getUser();
    if (user && event && event.entity) {
      event.entity.updatedBy = user.id;
      if (event.entity.deletedAt) {
        event.entity.deletedBy = user.id;
      }
    }
  }

  private getUser() {
    const cls = ClsServiceManager.getClsService();
    return cls?.get<AuthUser | undefined>(AUTH_USER_CONTEXT_KEY);
  }
}
