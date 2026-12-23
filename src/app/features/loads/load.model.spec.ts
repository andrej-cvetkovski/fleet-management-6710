import { NEXT_EVENTS, applyEvent, formatMinutes, routeText, timeAgo, updateState } from './load.model';

const NOW = Date.UTC(2026, 11, 23, 10, 0);
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();

describe('load status rules', () => {
  it('follows a normal trip from planned to unloaded', () => {
    let phase = applyEvent('planned', 'departed');
    expect(phase).toBe('driving');
    phase = applyEvent(phase, 'break');
    expect(phase).toBe('resting');
    phase = applyEvent(phase, 'resumed');
    phase = applyEvent(phase, 'at_border');
    expect(phase).toBe('at_border');
    phase = applyEvent(phase, 'border_crossed');
    phase = applyEvent(phase, 'unloaded');
    expect(phase).toBe('delivered');
  });

  it('refuses updates that make no sense', () => {
    expect(() => applyEvent('planned', 'unloaded')).toThrow('not possible while the load is planned');
    expect(() => applyEvent('at_border', 'break')).toThrow();
    expect(() => applyEvent('delivered', 'position')).toThrow();
  });

  it('allows nothing after unloading or cancelling', () => {
    expect(NEXT_EVENTS.delivered).toEqual([]);
    expect(NEXT_EVENTS.cancelled).toEqual([]);
  });
});

describe('update reminders', () => {
  it('asks for an update after 15 minutes and calls it overdue after 25', () => {
    expect(updateState({ phase: 'driving', lastEventAt: ago(10) }, NOW)).toBe('fresh');
    expect(updateState({ phase: 'driving', lastEventAt: ago(15) }, NOW)).toBe('due');
    expect(updateState({ phase: 'at_border', lastEventAt: ago(25) }, NOW)).toBe('overdue');
  });

  it('does not nag about loads that are not on the road', () => {
    expect(updateState({ phase: 'planned', lastEventAt: null }, NOW)).toBe('fresh');
    expect(updateState({ phase: 'delivered', lastEventAt: ago(600) }, NOW)).toBe('fresh');
  });
});

describe('formatting', () => {
  it('formats minutes and time ago', () => {
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(120)).toBe('2 h');
    expect(formatMinutes(-75)).toBe('1 h 15 min');
    expect(timeAgo(ago(0), NOW)).toBe('just now');
    expect(timeAgo(ago(18), NOW)).toBe('18 min ago');
    expect(timeAgo(ago(130), NOW)).toBe('2 h 10 min ago');
    expect(timeAgo(ago(3 * 1440), NOW)).toBe('3 days ago');
  });

  it('shows the route from the first loading to the last unloading stop', () => {
    const place = (city: string, country: string) => ({ city, country, region: '', lat: 0, lng: 0 });
    const stops = [
      { kind: 'loading' as const, place: place('Skopje', 'MK'), address: '', plannedAt: null },
      { kind: 'unloading' as const, place: place('Graz', 'AT'), address: '', plannedAt: null },
      { kind: 'unloading' as const, place: place('Munich', 'DE'), address: '', plannedAt: null },
    ];
    expect(routeText({ stops })).toBe('Skopje, MK → Munich, DE');
  });
});
