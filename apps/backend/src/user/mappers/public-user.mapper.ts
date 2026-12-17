import type { UserEntity } from '../../auth/schemas/auth.schema';
import { Mapper } from '../../shared/decorators/mapper.decorator';
import { BaseMapper } from '../../shared/mapper';
import { PublicUser } from '../models/public-user.model';

@Mapper({ model: PublicUser })
export class PublicUserMapper extends BaseMapper<PublicUser, UserEntity> {
  // Whitelist instead of copying the whole entity, so private columns never
  // reach the resolver output even if the field set grows.
  override toModel(entity: UserEntity | null | undefined): PublicUser | null {
    if (!entity) {
      return null;
    }
    return Object.assign(new PublicUser(), {
      id: entity.id,
      name: entity.name,
      image: entity.image ?? null,
    });
  }
}
