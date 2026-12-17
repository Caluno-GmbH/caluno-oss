import { describe, expect, it } from 'bun:test';
import { PermissionKey } from '@repo/data';
import { togglePermission } from './permission-selection';

const permissions = [
  { id: 'sv', key: PermissionKey.ShiftView },
  { id: 'se', key: PermissionKey.ShiftEdit },
  { id: 'ov', key: PermissionKey.OrgView },
  { id: 'oe', key: PermissionKey.OrgEdit },
  { id: 'rm', key: PermissionKey.RoleManage },
];

describe('togglePermission', () => {
  it('turns view on with edit', () => {
    expect(togglePermission([], 'se', permissions).sort()).toEqual([
      'se',
      'sv',
    ]);
  });

  it('keeps view when edit is turned off', () => {
    expect(togglePermission(['sv', 'se'], 'se', permissions)).toEqual(['sv']);
  });

  it('turns edit off with view', () => {
    expect(togglePermission(['sv', 'se', 'ov'], 'sv', permissions)).toEqual([
      'ov',
    ]);
  });

  it('leaves other areas and single permissions alone', () => {
    expect(togglePermission(['ov'], 'rm', permissions)).toEqual(['ov', 'rm']);
    expect(togglePermission(['ov', 'rm'], 'rm', permissions)).toEqual(['ov']);
  });

  it('does not add view twice', () => {
    expect(togglePermission(['sv'], 'se', permissions)).toEqual(['sv', 'se']);
  });
});
