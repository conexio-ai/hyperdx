import type { UserGroup } from '@hyperdx/common-utils/dist/userGroups';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import UserGroupsSection from '@/components/TeamSettings/UserGroupsSection';
import { useConfirm } from '@/useConfirm';
import {
  useDeleteUserGroup,
  useSaveUserGroup,
  useUserGroups,
} from '@/userGroups';

jest.mock('@/api', () => ({
  __esModule: true,
  default: {
    useTeamMembers: () => ({
      data: {
        data: [
          { _id: 'u1', name: 'Ada', email: 'ada@example.com' },
          { _id: 'u2', name: '', email: 'bo@example.com' },
        ],
      },
    }),
    useTags: () => ({ data: { data: ['fuel', 'identity'] } }),
  },
  hdxServer: jest.fn(),
}));
jest.mock('@/userGroups', () => ({
  useUserGroups: jest.fn(),
  useSaveUserGroup: jest.fn(),
  useDeleteUserGroup: jest.fn(),
}));
jest.mock('@/useConfirm', () => ({ useConfirm: jest.fn() }));

const mockUseUserGroups: jest.Mock = jest.mocked(useUserGroups);
const mockUseSave: jest.Mock = jest.mocked(useSaveUserGroup);
const mockUseDelete: jest.Mock = jest.mocked(useDeleteUserGroup);
const mockUseConfirm: jest.Mock = jest.mocked(useConfirm);

const saveMutate = jest.fn();
const deleteMutate = jest.fn();
const confirmFn = jest.fn();
let confirmAccepts = true;

const fuel: UserGroup = {
  id: 'g1',
  name: 'Fuel',
  tag: 'fuel',
  members: [
    { id: 'u1', name: 'Ada', email: 'ada@example.com' },
    { id: 'u2', email: 'bo@example.com' },
  ],
};

const setGroups = (data: UserGroup[]) =>
  mockUseUserGroups.mockReturnValue({ data, isLoading: false });

beforeEach(() => {
  jest.clearAllMocks();
  confirmAccepts = true;
  setGroups([]);
  mockUseSave.mockReturnValue({ mutate: saveMutate, isPending: false });
  mockUseDelete.mockReturnValue({ mutate: deleteMutate });
  confirmFn.mockImplementation(() => Promise.resolve(confirmAccepts));
  mockUseConfirm.mockReturnValue(confirmFn);
});

describe('UserGroupsSection', () => {
  it('shows nothing while the groups load', () => {
    mockUseUserGroups.mockReturnValue({ data: undefined, isLoading: true });

    renderWithMantine(<UserGroupsSection />);

    expect(screen.queryByText('No groups yet')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('keeps showing loaded groups when a refetch fails', () => {
    mockUseUserGroups.mockReturnValue({
      data: [fuel],
      isLoading: false,
      isError: true,
    });

    renderWithMantine(<UserGroupsSection />);

    expect(screen.getByTestId('user-group-row')).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load groups")).not.toBeInTheDocument();
  });

  it('shows an empty state with no groups', () => {
    renderWithMantine(<UserGroupsSection />);

    expect(screen.getByText('No groups yet')).toBeInTheDocument();
    expect(screen.getByTestId('create-user-group-button')).toBeInTheDocument();
  });

  it('lists each group with its tag and members', () => {
    setGroups([fuel]);

    renderWithMantine(<UserGroupsSection />);

    const row = screen.getByTestId('user-group-row');
    expect(row).toHaveTextContent('Fuel');
    expect(row).toHaveTextContent('fuel');
    expect(row).toHaveTextContent('Ada, bo@example.com');
  });

  it('deletes a group once confirmed', async () => {
    setGroups([fuel]);
    renderWithMantine(<UserGroupsSection />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(deleteMutate).toHaveBeenCalledWith('g1', expect.any(Object)),
    );
  });

  it('keeps the group when the delete is cancelled', async () => {
    confirmAccepts = false;
    setGroups([fuel]);
    renderWithMantine(<UserGroupsSection />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(confirmFn).toHaveBeenCalledWith(expect.anything(), 'Delete', {
        variant: 'danger',
      }),
    );
    expect(deleteMutate).not.toHaveBeenCalled();
  });

  it('saves edits to an existing group', async () => {
    setGroups([fuel]);
    renderWithMantine(<UserGroupsSection />);

    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const name = await screen.findByTestId('user-group-name-input');
    expect(name).toHaveValue('Fuel');
    await userEvent.clear(name);
    await userEvent.type(name, 'Fuel team');
    await userEvent.click(screen.getByTestId('user-group-save-button'));

    await waitFor(() =>
      expect(saveMutate).toHaveBeenCalledWith(
        { id: 'g1', name: 'Fuel team', tag: 'fuel', memberIds: ['u1', 'u2'] },
        expect.any(Object),
      ),
    );
  });

  it('needs a name and a tag to create a group', async () => {
    renderWithMantine(<UserGroupsSection />);

    await userEvent.click(screen.getByTestId('create-user-group-button'));
    await userEvent.click(await screen.findByTestId('user-group-save-button'));

    expect(await screen.findByText('Name the group')).toBeInTheDocument();
    expect(
      screen.getByText("Choose the tag on this group's dashboards"),
    ).toBeInTheDocument();
    expect(saveMutate).not.toHaveBeenCalled();
  });

  it('creates a group', async () => {
    renderWithMantine(<UserGroupsSection />);

    await userEvent.click(screen.getByTestId('create-user-group-button'));
    await userEvent.type(
      await screen.findByTestId('user-group-name-input'),
      'Identity',
    );
    await userEvent.type(
      screen.getByTestId('user-group-tag-input'),
      'identity',
    );
    await userEvent.click(screen.getByTestId('user-group-save-button'));

    await waitFor(() =>
      expect(saveMutate).toHaveBeenCalledWith(
        { id: undefined, name: 'Identity', tag: 'identity', memberIds: [] },
        expect.any(Object),
      ),
    );
  });
});
