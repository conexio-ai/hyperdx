import type { UserGroup } from '@hyperdx/common-utils/dist/userGroups';

import { groupTagsForUser } from '@/userGroups';

const group = (tag: string, memberIds: string[]): UserGroup => ({
  id: `group-${tag}`,
  name: tag,
  tag,
  members: memberIds.map(id => ({ id, email: `${id}@example.com` })),
});

describe('groupTagsForUser', () => {
  it('returns the tags of the groups the user is in', () => {
    const groups = [
      group('fuel', ['me', 'ada']),
      group('identity', ['ada']),
      group('coco-api', ['me']),
    ];

    expect(groupTagsForUser(groups, 'me')).toEqual(['fuel', 'coco-api']);
  });

  it('lists a tag once when two groups share it in different cases', () => {
    const groups = [group('Fuel', ['me']), group('fuel', ['me'])];

    expect(groupTagsForUser(groups, 'me')).toEqual(['fuel']);
  });

  it('returns nothing before the user or groups are known', () => {
    expect(groupTagsForUser(undefined, 'me')).toEqual([]);
    expect(groupTagsForUser([group('fuel', ['me'])], undefined)).toEqual([]);
  });
});
