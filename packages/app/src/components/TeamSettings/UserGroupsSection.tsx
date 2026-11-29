import { useState } from 'react';
import { Badge } from '@clickhouse/click-ui';
import type { UserGroup } from '@hyperdx/common-utils/dist/userGroups';
import { Box, Button, Card, Group, Stack, Table, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconPencil, IconPlus } from '@tabler/icons-react';

import EmptyState from '@/components/EmptyState';
import { useConfirm } from '@/useConfirm';
import { useDeleteUserGroup, useUserGroups } from '@/userGroups';

import UserGroupEditorModal from './UserGroupEditorModal';

export default function UserGroupsSection() {
  const { data, isLoading, isError } = useUserGroups();
  const groups = data ?? [];
  const deleteGroup = useDeleteUserGroup();
  const confirm = useConfirm();
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editedGroup, setEditedGroup] = useState<UserGroup | null>(null);

  const openEditor = (group: UserGroup | null) => {
    setEditedGroup(group);
    setIsEditorOpen(true);
  };

  const onDelete = async (group: UserGroup) => {
    const confirmed = await confirm(
      <>
        Delete the group <b>{group.name}</b>? Its dashboards and members are not
        changed.
      </>,
      'Delete',
      { variant: 'danger' },
    );
    if (!confirmed) {
      return;
    }
    deleteGroup.mutate(group.id, {
      onError: () =>
        notifications.show({
          color: 'red',
          message: `Couldn't delete ${group.name}`,
        }),
    });
  };

  const createButton = (
    <Button
      variant="primary"
      size="xs"
      leftSection={<IconPlus size={14} />}
      onClick={() => openEditor(null)}
      data-testid="create-user-group-button"
    >
      Create group
    </Button>
  );

  return (
    <Box data-testid="user-groups-section">
      {isLoading ? null : isError && data == null ? (
        <Text size="sm" variant="danger">
          Couldn&apos;t load groups
        </Text>
      ) : groups.length === 0 ? (
        <EmptyState
          variant="card"
          fullWidth
          title="No groups yet"
          description="Put members in a group and pick the tag on its dashboards. They see those dashboards first on the Dashboards page."
        >
          {createButton}
        </EmptyState>
      ) : (
        <Stack gap="sm">
          <Group justify="flex-end">{createButton}</Group>
          <Card>
            <Table horizontalSpacing="md" verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Group</Table.Th>
                  <Table.Th>Dashboard tag</Table.Th>
                  <Table.Th>Members</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {groups.map(group => (
                  <Table.Tr key={group.id} data-testid="user-group-row">
                    <Table.Td>{group.name}</Table.Td>
                    <Table.Td>
                      <Badge size="sm" text={group.tag} />
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" lineClamp={2}>
                        {group.members.length === 0
                          ? 'No members'
                          : group.members
                              .map(member => member.name || member.email)
                              .join(', ')}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Group gap="xs" justify="flex-end" wrap="nowrap">
                        <Button
                          variant="secondary"
                          size="xs"
                          leftSection={<IconPencil size={14} />}
                          onClick={() => openEditor(group)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="danger"
                          size="xs"
                          onClick={() => onDelete(group)}
                        >
                          Delete
                        </Button>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Card>
        </Stack>
      )}
      <UserGroupEditorModal
        group={editedGroup}
        opened={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
      />
    </Box>
  );
}
