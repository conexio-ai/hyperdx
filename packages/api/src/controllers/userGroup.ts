import type {
  UserGroup,
  UserGroupInput,
} from '@hyperdx/common-utils/dist/userGroups';

import { NOT_VIRTUAL } from '@/controllers/user';
import type { ObjectId } from '@/models';
import User from '@/models/user';
import UserGroupModel, { type IUserGroup } from '@/models/userGroup';

/** Whether every id is a person on the team, not a service account. */
export async function areTeamMembers(teamId: ObjectId, userIds: string[]) {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) {
    return true;
  }
  const count = await User.countDocuments({
    _id: { $in: ids },
    team: teamId,
    ...NOT_VIRTUAL,
  });
  return count === ids.length;
}

// Members no longer on the team drop out here, so removing someone from the
// team removes them from every group without a cleanup step.
async function toUserGroups(
  teamId: ObjectId,
  groups: Pick<IUserGroup, '_id' | 'name' | 'tag' | 'members'>[],
): Promise<UserGroup[]> {
  const memberIds = [...new Set(groups.flatMap(g => g.members.map(String)))];
  const users =
    memberIds.length === 0
      ? []
      : await User.find(
          { _id: { $in: memberIds }, team: teamId, ...NOT_VIRTUAL },
          { name: 1, email: 1 },
        ).lean();
  const usersById = new Map(users.map(u => [u._id.toString(), u]));
  return groups.map(group => ({
    id: group._id.toString(),
    name: group.name,
    tag: group.tag,
    members: group.members.flatMap(memberId => {
      const user = usersById.get(memberId.toString());
      return user == null
        ? []
        : [{ id: user._id.toString(), name: user.name, email: user.email }];
    }),
  }));
}

export async function getUserGroups(teamId: ObjectId) {
  const groups = await UserGroupModel.find({ team: teamId }).lean();
  groups.sort((a, b) => a.name.localeCompare(b.name));
  return toUserGroups(teamId, groups);
}

export async function createUserGroup(
  teamId: ObjectId,
  createdBy: ObjectId,
  { name, tag, memberIds }: UserGroupInput,
) {
  const group = await UserGroupModel.create({
    team: teamId,
    createdBy,
    name,
    tag,
    members: [...new Set(memberIds)],
  });
  const [result] = await toUserGroups(teamId, [group]);
  return result;
}

/** Null when the team has no group with this id. */
export async function updateUserGroup(
  teamId: ObjectId,
  id: string,
  { name, tag, memberIds }: UserGroupInput,
) {
  const group = await UserGroupModel.findOneAndUpdate(
    { _id: id, team: teamId },
    { $set: { name, tag, members: [...new Set(memberIds)] } },
    { new: true },
  ).lean();
  if (group == null) {
    return null;
  }
  const [result] = await toUserGroups(teamId, [group]);
  return result;
}

/** False when the team has no group with this id. */
export async function deleteUserGroup(teamId: ObjectId, id: string) {
  const { deletedCount } = await UserGroupModel.deleteOne({
    _id: id,
    team: teamId,
  });
  return deletedCount > 0;
}
