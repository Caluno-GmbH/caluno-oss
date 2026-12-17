import { describe, expect, it, mock } from 'bun:test';
import { AreaListenerRegistry } from './area-listeners';
import { ChangeArea } from './query-meta';

describe('AreaListenerRegistry', () => {
  it('calls a listener once when any of its areas changed', () => {
    const registry = new AreaListenerRegistry();
    const callback = mock(() => {});
    registry.register(
      [ChangeArea.Memberships, ChangeArea.MembershipRequests],
      callback,
    );

    registry.notifyAreas(
      new Set([ChangeArea.Memberships, ChangeArea.MembershipRequests]),
    );

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('ignores changes outside its areas', () => {
    const registry = new AreaListenerRegistry();
    const callback = mock(() => {});
    registry.register([ChangeArea.Memberships], callback);

    registry.notifyAreas(new Set([ChangeArea.Contracts]));

    expect(callback).not.toHaveBeenCalled();
  });

  it('stops calling after unregister', () => {
    const registry = new AreaListenerRegistry();
    const callback = mock(() => {});
    const unregister = registry.register([ChangeArea.Memberships], callback);

    unregister();
    registry.notifyAreas(new Set([ChangeArea.Memberships]));
    registry.notifyAll();

    expect(callback).not.toHaveBeenCalled();
  });

  it('notifyAll reaches every listener once', () => {
    const registry = new AreaListenerRegistry();
    const first = mock(() => {});
    const second = mock(() => {});
    registry.register([ChangeArea.Memberships], first);
    registry.register([ChangeArea.Contracts], second);

    registry.notifyAll();

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('keeps notifying the rest when a listener unregisters inside its callback', () => {
    const registry = new AreaListenerRegistry();
    const second = mock(() => {});
    const unregisterFirst = registry.register([ChangeArea.Memberships], () => {
      unregisterFirst();
    });
    registry.register([ChangeArea.Memberships], second);

    registry.notifyAreas(new Set([ChangeArea.Memberships]));

    expect(second).toHaveBeenCalledTimes(1);
  });
});
