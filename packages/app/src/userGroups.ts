import type {
  UserGroup,
  UserGroupInput,
} from '@hyperdx/common-utils/dist/userGroups';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { hdxServer } from './api';
import { IS_LOCAL_MODE } from './config';

const USER_GROUPS_QUERY_KEY = ['user-groups'];

export function useUserGroups() {
  return useQuery({
    queryKey: USER_GROUPS_QUERY_KEY,
    // The dashboards list waits on this to pick its tab, so don't retry long.
    retry: 1,
    // Local mode has no API and no users, so it has no groups.
    queryFn: () =>
      IS_LOCAL_MODE
        ? Promise.resolve<UserGroup[]>([])
        : hdxServer('user-groups').json<UserGroup[]>(),
  });
}

export function useSaveUserGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...json }: UserGroupInput & { id?: string }) =>
      id == null
        ? hdxServer('user-groups', { method: 'POST', json }).json<UserGroup>()
        : hdxServer(`user-groups/${id}`, {
            method: 'PUT',
            json,
          }).json<UserGroup>(),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: USER_GROUPS_QUERY_KEY }),
  });
}

export function useDeleteUserGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      hdxServer(`user-groups/${id}`, { method: 'DELETE' }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: USER_GROUPS_QUERY_KEY }),
  });
}

/**
 * Tags of the groups the user is in, one per tag regardless of case, in the
 * casing the group stored.
 */
export function groupTagsForUser(
  groups: UserGroup[] | undefined,
  userId: string | undefined,
): string[] {
  if (groups == null || userId == null) {
    return [];
  }
  const tags = new Map<string, string>();
  for (const group of groups) {
    if (group.members.some(member => member.id === userId)) {
      tags.set(group.tag.toLowerCase(), group.tag);
    }
  }
  return [...tags.values()];
}
