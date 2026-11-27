import { describe, expect, it } from 'bun:test';
import { Mapper } from './decorators/mapper.decorator';
import { BaseMapper } from './mapper';

class Thing {
  id!: string;
  tags: string[] = [];
  body!: unknown;

  get label(): string {
    return `thing:${this.id}`;
  }
}

type ThingEntity = { id: string; body: unknown; tags?: string[] };

@Mapper({ model: Thing })
class ThingMapper extends BaseMapper<Thing, ThingEntity> {}

describe('BaseMapper', () => {
  const mapper = new ThingMapper();

  it('returns an instance of the model with the entity values', () => {
    const model = mapper.toModelOrThrow({ id: 'a', body: { x: 1 } });
    expect(model).toBeInstanceOf(Thing);
    expect(model.id).toBe('a');
    expect(model.label).toBe('thing:a');
    expect(model.body).toEqual({ x: 1 });
  });

  it('keeps model defaults the entity does not set', () => {
    expect(mapper.toModelOrThrow({ id: 'a', body: null }).tags).toEqual([]);
  });

  it('does not deep-copy JSON values', () => {
    const body = { blocks: [{ id: 'b1' }] };
    expect(mapper.toModelOrThrow({ id: 'a', body }).body).toBe(body);
  });

  it('maps null to null and drops nulls from arrays', () => {
    expect(mapper.toModel(null)).toBeNull();
    expect(mapper.toArray([{ id: 'a', body: null }, null])).toHaveLength(1);
  });
});
