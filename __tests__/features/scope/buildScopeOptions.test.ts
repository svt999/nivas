import {
  applyView,
  buildScopeOptions,
  canDo,
  canSwitchView,
  describeLostAccess,
  type BlockRow,
  type MembershipRow,
} from '@/features/scope/api';

const X = { name: 'Apartment X', plan: 'free' as const };
const m = (over: Partial<MembershipRow>): MembershipRow => ({
  id: Math.random().toString(),
  role: 'owner',
  apartment_id: 'apt-x',
  block_id: 'blk-a',
  flat_id: null,
  apartments: X,
  blocks: { name: 'A' },
  ...over,
});

describe('buildScopeOptions', () => {
  it('gives an owner their block with the flats they own', () => {
    const options = buildScopeOptions(
      [
        m({ role: 'owner', flat_id: 'f1', flats: { flat_number: 'A-101' } }),
        m({ role: 'owner', flat_id: 'f2', flats: { flat_number: 'A-102' } }),
      ],
      [],
    );
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({
      blockId: 'blk-a',
      role: 'owner',
      isAdmin: false,
      isApartmentAdmin: false,
      ownedFlatIds: ['f1', 'f2'],
      ownedFlatNumbers: ['A-101', 'A-102'],
    });
  });

  it('uses the strongest role when someone is owner and block admin of the same block', () => {
    const options = buildScopeOptions(
      [m({ role: 'owner', flat_id: 'f1' }), m({ role: 'block_admin', flat_id: null })],
      [],
    );
    expect(options[0]).toMatchObject({ role: 'block_admin', isAdmin: true, ownedFlatIds: ['f1'] });
  });

  it('lets apartment admins pick every block of their apartment', () => {
    const blocks: BlockRow[] = [
      { id: 'blk-a', name: 'A', apartment_id: 'apt-x' },
      { id: 'blk-b', name: 'B', apartment_id: 'apt-x' },
    ];
    const options = buildScopeOptions(
      [m({ role: 'apartment_admin', block_id: null, blocks: null })],
      blocks,
    );
    expect(options.map((o) => o.blockName)).toEqual(['A', 'B']);
    expect(
      options.every((o) => o.isApartmentAdmin && o.isAdmin && o.role === 'apartment_admin'),
    ).toBe(true);
  });

  it('ignores blocks of apartments the user does not administer', () => {
    const options = buildScopeOptions(
      [m({ role: 'block_admin' })],
      [{ id: 'blk-z', name: 'Z', apartment_id: 'apt-other' }],
    );
    expect(options.map((o) => o.blockId)).toEqual(['blk-a']);
  });

  it('sorts by apartment then block name', () => {
    const options = buildScopeOptions(
      [
        m({
          role: 'owner',
          flat_id: 'f9',
          apartment_id: 'apt-y',
          block_id: 'blk-m',
          apartments: { name: 'Apartment Y', plan: 'paid' },
          blocks: { name: 'Main' },
        }),
        m({ role: 'owner', flat_id: 'f1', block_id: 'blk-b', blocks: { name: 'B' } }),
        m({ role: 'owner', flat_id: 'f2' }),
      ],
      [],
    );
    expect(options.map((o) => `${o.apartmentName}/${o.blockName}`)).toEqual([
      'Apartment X/A',
      'Apartment X/B',
      'Apartment Y/Main',
    ]);
    expect(options[2]?.apartmentPlan).toBe('paid');
  });

  it('returns nothing for a user without memberships', () => {
    expect(buildScopeOptions([], [])).toEqual([]);
  });
});

describe('tenants (feature 017)', () => {
  const tenant = m({ role: 'tenant', flat_id: 'f1', flats: { flat_number: 'A-101' } });

  it('never makes a tenant an admin, and lists the flat as rented', () => {
    const [option] = buildScopeOptions([tenant], []);
    expect(option).toMatchObject({
      role: 'tenant',
      isAdmin: false,
      isApartmentAdmin: false,
      secretary: null,
      ownedFlatIds: [],
      rentedFlatIds: ['f1'],
      rentedFlatNumbers: ['A-101'],
    });
    expect(canDo(option ?? null, 'bills')).toBe(false);
    expect(canSwitchView(option ?? null)).toBe(false);
  });

  it('never treats an unknown role as an admin', () => {
    const [option] = buildScopeOptions([m({ role: 'visitor' as never })], []);
    expect(option?.isAdmin).toBe(false);
  });

  it('keeps each block separate for an admin who rents elsewhere', () => {
    const options = buildScopeOptions(
      [m({ role: 'block_admin' }), { ...tenant, block_id: 'blk-b', blocks: { name: 'B' } }],
      [],
    );
    expect(options.map((o) => [o.blockName, o.role, o.isAdmin])).toEqual([
      ['A', 'block_admin', true],
      ['B', 'tenant', false],
    ]);
  });

  it('shows a person who owns one flat and rents another as an owner with both flats', () => {
    const [option] = buildScopeOptions([tenant, m({ role: 'owner', flat_id: 'f2' })], []);
    expect(option).toMatchObject({
      role: 'owner',
      isAdmin: false,
      ownedFlatIds: ['f2'],
      rentedFlatIds: ['f1'],
    });
  });

  it('opens a rented flat as a tenant when switching view', () => {
    const [option] = buildScopeOptions([tenant], []);
    const acting = { ...option!, role: 'apartment_admin' as const, isAdmin: true };
    expect(applyView(acting, 'f1')).toMatchObject({
      role: 'tenant',
      isAdmin: false,
      rentedFlatIds: ['f1'],
      ownedFlatIds: [],
    });
  });
});

describe('describeLostAccess', () => {
  const asAdmin = buildScopeOptions(
    [m({ role: 'block_admin' }), m({ role: 'owner', flat_id: 'f1' })],
    [],
  );
  const asOwner = buildScopeOptions([m({ role: 'owner', flat_id: 'f1' })], []);

  it('says nothing when nothing was lost', () => {
    expect(describeLostAccess(asOwner, asOwner)).toBeNull();
    expect(describeLostAccess(asOwner, asAdmin)).toBeNull();
  });

  it('explains a handover: admin back to owner', () => {
    expect(describeLostAccess(asAdmin, asOwner)).toBe(
      'You are no longer the admin of block A. You can still see it as an owner.',
    );
  });

  it('explains losing a block completely', () => {
    expect(describeLostAccess(asOwner, [])).toBe('You no longer have access to block A.');
  });
});
