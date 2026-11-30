import { EntitySubscriberInterface, EventSubscriber, InsertEvent, UpdateEvent } from 'typeorm';
import { ClsServiceManager } from 'nestjs-cls';
import { BaseEntity } from '../entity/base-entity';
import { TokenPayload } from '@/src/modules/auth/application/interfaces/token-paylaod';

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
    return cls?.get<TokenPayload | undefined>('user');
  }
}
