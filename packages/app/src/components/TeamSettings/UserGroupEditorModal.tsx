import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { MAX_TAG_LENGTH } from '@hyperdx/common-utils/dist/types';
import {
  MAX_USER_GROUP_NAME_LENGTH,
  type UserGroup,
  type UserGroupInput,
} from '@hyperdx/common-utils/dist/userGroups';
import {
  Autocomplete,
  Button,
  Group,
  Modal,
  MultiSelect,
  Stack,
  Text,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';

import api from '@/api';
import { InlineNameInputControlled } from '@/components/InlineNameInput/InlineNameInput';
import { useSaveUserGroup } from '@/userGroups';
import { getApiErrorMessage } from '@/utils/apiErrors';

function toFormValues(group: UserGroup | null): UserGroupInput {
  return {
    name: group?.name ?? '',
    tag: group?.tag ?? '',
    memberIds: group?.members.map(member => member.id) ?? [],
  };
}

const isFilled = (value: string) => value.trim() !== '';

/** Creates a group when `group` is null, otherwise edits it. */
export default function UserGroupEditorModal({
  group,
  opened,
  onClose,
}: {
  group: UserGroup | null;
  opened: boolean;
  onClose: () => void;
}) {
  const saveGroup = useSaveUserGroup();
  const { data: members } = api.useTeamMembers();
  const { data: tags } = api.useTags('dashboard');
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<UserGroupInput>({
    defaultValues: toFormValues(group),
  });
  // A save still in flight would otherwise close whichever editor is open
  // when it finishes.
  const close = () => {
    if (!saveGroup.isPending) {
      onClose();
    }
  };

  useEffect(() => {
    if (opened) {
      reset(toFormValues(group));
    }
  }, [opened, group, reset]);

  const memberOptions = useMemo(
    () =>
      (members?.data ?? []).map(member => ({
        value: member._id,
        label:
          member.name && member.name !== member.email
            ? `${member.name} (${member.email})`
            : member.email,
      })),
    [members],
  );

  const onSubmit = handleSubmit(values =>
    saveGroup.mutate(
      { id: group?.id, ...values },
      {
        onSuccess: onClose,
        onError: async error =>
          notifications.show({
            color: 'red',
            message: await getApiErrorMessage(error, "Couldn't save the group"),
          }),
      },
    ),
  );

  return (
    <Modal
      opened={opened}
      onClose={close}
      centered
      title={group == null ? 'Create group' : 'Edit group'}
    >
      <form onSubmit={onSubmit}>
        <Stack>
          {/* In the body, not the modal title: the title's heading font
              throws off the field's width and clips the name. */}
          <InlineNameInputControlled
            control={control}
            name="name"
            rules={{
              validate: value =>
                (typeof value === 'string' && isFilled(value)) ||
                'Name the group',
            }}
            placeholder="Untitled group"
            aria-label="Group name"
            maxLength={MAX_USER_GROUP_NAME_LENGTH}
            data-testid="user-group-name-input"
          />
          {errors.name?.message && (
            <Text size="xs" variant="danger" mt={-12}>
              {errors.name.message}
            </Text>
          )}
          <Controller
            control={control}
            name="tag"
            rules={{
              validate: value =>
                isFilled(value) || "Choose the tag on this group's dashboards",
            }}
            render={({ field, fieldState }) => (
              <Autocomplete
                {...field}
                label="Dashboard tag"
                description="Members see dashboards with this tag under My groups."
                data={tags?.data ?? []}
                maxLength={MAX_TAG_LENGTH}
                error={fieldState.error?.message}
                data-testid="user-group-tag-input"
              />
            )}
          />
          <Controller
            control={control}
            name="memberIds"
            render={({ field }) => (
              <MultiSelect
                {...field}
                label="Members"
                placeholder="Add members"
                data={memberOptions}
                searchable
                data-testid="user-group-members-input"
              />
            )}
          />
          <Group justify="flex-end">
            <Button
              variant="secondary"
              onClick={close}
              disabled={saveGroup.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              loading={saveGroup.isPending}
              data-testid="user-group-save-button"
            >
              {group == null ? 'Create' : 'Save'}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
