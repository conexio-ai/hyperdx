import type { UserGroup } from '@hyperdx/common-utils/dist/userGroups';
import { fireEvent, screen } from '@testing-library/react';

import DashboardsListPage from '@/components/Dashboards/DashboardsListPage';
import type { Dashboard } from '@/dashboard';
import type { Favorite } from '@/favorites';

const mockQueryState = new Map<string, unknown>();
const mockSetQueryState = new Map<string, jest.Mock>();
let mockDashboards: Dashboard[] = [];
let mockFavorites: Favorite[] = [];
let mockMe: { id: string; email: string } | null = null;
let mockMePending = false;
let mockFavoritesPending = false;
let mockFavoritesError = false;
let mockTeamTags: string[] = [];
let mockUserGroups: UserGroup[] = [];
let mockUserGroupsPending = false;

jest.mock('next/head', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('next/router', () => ({
  __esModule: true,
  default: { push: jest.fn() },
}));
jest.mock('nuqs', () => {
  const actual = jest.requireActual('nuqs');
  return {
    ...actual,
    useQueryState: (key: string, parser?: { defaultValue?: unknown }) => {
      if (!mockSetQueryState.has(key)) {
        mockSetQueryState.set(key, jest.fn());
      }
      return [
        mockQueryState.get(key) ?? parser?.defaultValue ?? null,
        mockSetQueryState.get(key),
      ];
    },
  };
});
jest.mock('@/api', () => ({
  __esModule: true,
  default: {
    useMe: () => ({ data: mockMe, isPending: mockMePending }),
    useTags: () => ({ data: { data: mockTeamTags }, refetch: jest.fn() }),
  },
}));
jest.mock('@/dashboard', () => ({
  useDashboards: () => ({
    data: mockDashboards,
    isLoading: false,
    isError: false,
  }),
  useCreateDashboard: () => ({ mutate: jest.fn(), isPending: false }),
  useDeleteDashboard: () => ({ mutate: jest.fn() }),
}));
jest.mock('@/favorites', () => ({
  useFavorites: () => ({
    data: mockFavorites,
    isPending: mockFavoritesPending,
    isError: mockFavoritesError,
  }),
}));
jest.mock('@/userGroups', () => ({
  ...jest.requireActual('@/userGroups'),
  useUserGroups: () => ({
    data: mockUserGroupsPending ? undefined : mockUserGroups,
    isPending: mockUserGroupsPending,
  }),
}));
jest.mock('@/layout', () => ({
  withAppNav: (component: unknown) => component,
}));
jest.mock('@/brand', () => ({
  useBrandDisplayName: () => 'ClickStack',
  usePageTitle: (page?: string) =>
    page ? `${page} - ClickStack` : 'ClickStack',
}));
jest.mock('@/useConfirm', () => ({
  useConfirm: () => jest.fn(),
}));
jest.mock('@/components/ListingCard', () => ({
  ListingCard: ({ name }: { name: string }) => <div>{name}</div>,
}));
jest.mock('@/components/AlertStatusIcon', () => ({
  AlertStatusIcon: () => null,
}));
jest.mock('@/config', () => ({
  IS_K8S_DASHBOARD_ENABLED: false,
}));

function makeDashboard(
  partial: Partial<Dashboard> & { id: string },
): Dashboard {
  return { name: partial.id, tiles: [], tags: [], ...partial };
}

function userGroup(tag: string, memberIds: string[]): UserGroup {
  return {
    id: `group-${tag}`,
    name: tag,
    tag,
    members: memberIds.map(id => ({ id, email: `${id}@hyperdx.io` })),
  };
}

function favorite(resourceId: string): Favorite {
  return { id: `fav-${resourceId}`, resourceType: 'dashboard', resourceId };
}

describe('DashboardsListPage', () => {
  beforeEach(() => {
    mockQueryState.clear();
    mockSetQueryState.clear();
    mockDashboards = [];
    mockFavorites = [];
    mockMe = { id: 'me', email: 'me@hyperdx.io' };
    mockMePending = false;
    mockFavoritesPending = false;
    mockFavoritesError = false;
    mockTeamTags = [];
    mockUserGroups = [];
    mockUserGroupsPending = false;
  });

  it('renders a multi-tag dashboard once rather than under each tag', () => {
    mockDashboards = [
      makeDashboard({ id: 'a', name: 'Checkout', tags: ['prod', 'billing'] }),
    ];

    renderWithMantine(<DashboardsListPage />);

    expect(screen.getAllByText('Checkout')).toHaveLength(1);
    expect(screen.queryByText('Untagged')).not.toBeInTheDocument();
  });

  it('offers the all, favorites and my dashboards tabs', () => {
    renderWithMantine(<DashboardsListPage />);

    expect(screen.getByTestId('dashboards-tab-all')).toBeInTheDocument();
    expect(screen.getByTestId('dashboards-tab-favorites')).toBeInTheDocument();
    expect(screen.getByTestId('dashboards-tab-mine')).toBeInTheDocument();
  });

  it('hides the my dashboards tab when the current user is unknown', () => {
    mockMe = null;

    renderWithMantine(<DashboardsListPage />);

    expect(screen.queryByTestId('dashboards-tab-mine')).not.toBeInTheDocument();
  });

  it('shows favorited dashboards only on the favorites tab', () => {
    mockQueryState.set('tab', 'favorites');
    mockFavorites = [favorite('a')];
    mockDashboards = [
      makeDashboard({ id: 'a', name: 'Checkout' }),
      makeDashboard({ id: 'b', name: 'Staging' }),
    ];

    renderWithMantine(<DashboardsListPage />);

    expect(screen.getByText('Checkout')).toBeInTheDocument();
    expect(screen.queryByText('Staging')).not.toBeInTheDocument();
  });

  it('no longer pins favorites above the list on the all tab', () => {
    mockFavorites = [favorite('a')];
    mockDashboards = [makeDashboard({ id: 'a', name: 'Checkout' })];

    renderWithMantine(<DashboardsListPage />);

    expect(
      screen.queryByTestId('favorite-dashboards-section'),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText('Checkout')).toHaveLength(1);
  });

  it('defaults the sort to last updated', () => {
    renderWithMantine(<DashboardsListPage />);

    expect(screen.getByTestId('dashboards-sort-select')).toHaveValue(
      'Last updated',
    );
  });

  it('orders the grid by the selected sort', () => {
    mockQueryState.set('sort', 'name');
    mockDashboards = [
      makeDashboard({ id: 'c', name: 'Checkout' }),
      makeDashboard({ id: 'a', name: 'Alerts' }),
    ];

    renderWithMantine(<DashboardsListPage />);

    const names = screen
      .getAllByText(/^(Alerts|Checkout)$/)
      .map(node => node.textContent);
    expect(names).toEqual(['Alerts', 'Checkout']);
  });

  it('tells the user the favorites tab is empty rather than the whole list', () => {
    mockQueryState.set('tab', 'favorites');
    mockDashboards = [makeDashboard({ id: 'a', name: 'Checkout' })];

    renderWithMantine(<DashboardsListPage />);

    expect(screen.getByText('No favorite dashboards yet')).toBeInTheDocument();
  });

  it('keeps only dashboards that carry every selected tag', () => {
    mockQueryState.set('tag', ['prod', 'billing']);
    mockDashboards = [
      makeDashboard({
        id: 'a',
        name: 'Checkout',
        tags: ['prod', 'billing'],
      }),
      makeDashboard({ id: 'b', name: 'Prod only', tags: ['prod'] }),
    ];

    renderWithMantine(<DashboardsListPage />);

    expect(screen.getByText('Checkout')).toBeInTheDocument();
    expect(screen.queryByText('Prod only')).not.toBeInTheDocument();
  });

  it('shows the selected tag count on the filter button rather than pills', () => {
    mockQueryState.set('tag', ['prod', 'billing']);
    mockDashboards = [
      makeDashboard({ id: 'a', name: 'Checkout', tags: ['prod', 'billing'] }),
    ];

    renderWithMantine(<DashboardsListPage />);

    expect(screen.getByTestId('dashboards-tag-filter')).toHaveTextContent(
      'Tags2',
    );
  });

  // The label stays put so the count appearing cannot resize the toolbar.
  it('keeps the filter button label unchanged before anything is selected', () => {
    mockDashboards = [
      makeDashboard({ id: 'a', name: 'Checkout', tags: ['prod'] }),
    ];

    renderWithMantine(<DashboardsListPage />);

    expect(screen.getByTestId('dashboards-tag-filter').textContent).toBe(
      'Tags',
    );
  });

  it('hides the tag filter when no dashboard carries a tag', () => {
    mockDashboards = [makeDashboard({ id: 'a', name: 'Checkout' })];

    renderWithMantine(<DashboardsListPage />);

    expect(
      screen.queryByTestId('dashboards-tag-filter'),
    ).not.toBeInTheDocument();
  });

  it('keeps the tag filter reachable when a shared filter matches no tag', () => {
    mockQueryState.set('tag', ['deleted-tag']);
    mockDashboards = [makeDashboard({ id: 'a', name: 'Checkout' })];

    renderWithMantine(<DashboardsListPage />);

    expect(screen.getByTestId('dashboards-tag-filter')).toBeInTheDocument();
  });

  it('falls back to the all tab when a shared mine link has no current user', () => {
    mockQueryState.set('tab', 'mine');
    mockMe = null;
    mockDashboards = [
      makeDashboard({
        id: 'a',
        name: 'Checkout',
        createdBy: { email: 'someone@hyperdx.io' },
      }),
    ];

    renderWithMantine(<DashboardsListPage />);

    expect(screen.getByTestId('dashboards-tab-all')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('Checkout')).toBeInTheDocument();
  });

  // Without ?tab= the page waits for the user's groups to pick a tab; see
  // "waits for the groups before picking a tab".
  it('shows the all tab while the current user and favorites are still loading', () => {
    mockQueryState.set('tab', 'all');
    mockMePending = true;
    mockUserGroupsPending = true;
    mockFavoritesPending = true;
    mockDashboards = [makeDashboard({ id: 'a', name: 'Checkout' })];

    renderWithMantine(<DashboardsListPage />);

    expect(screen.getByText('Checkout')).toBeInTheDocument();
    expect(screen.queryByText('Loading dashboards...')).not.toBeInTheDocument();
  });

  it('waits for favorites before judging the favorites tab empty', () => {
    mockQueryState.set('tab', 'favorites');
    mockFavoritesPending = true;
    mockDashboards = [makeDashboard({ id: 'a', name: 'Checkout' })];

    renderWithMantine(<DashboardsListPage />);

    expect(screen.getByText('Loading dashboards...')).toBeInTheDocument();
    expect(
      screen.queryByText('No favorite dashboards yet'),
    ).not.toBeInTheDocument();
  });

  it('writes the chosen tab into the query state', () => {
    renderWithMantine(<DashboardsListPage />);

    fireEvent.click(screen.getByTestId('dashboards-tab-favorites'));

    expect(mockSetQueryState.get('tab')).toHaveBeenCalledWith('favorites');
  });

  it('writes the chosen sort into the query state', async () => {
    renderWithMantine(<DashboardsListPage />);

    // Mantine opens the list on pointerdown, and the options stay hidden
    // until the dropdown is positioned.
    fireEvent.mouseDown(screen.getByTestId('dashboards-sort-select'));
    fireEvent.click(
      await screen.findByRole('option', { name: 'Name (A–Z)', hidden: true }),
    );

    expect(mockSetQueryState.get('sort')).toHaveBeenCalledWith('name');
  });

  it('writes the ticked tag into the query state', async () => {
    mockTeamTags = ['prod'];
    mockDashboards = [
      makeDashboard({ id: 'a', name: 'Checkout', tags: ['prod'] }),
    ];
    renderWithMantine(<DashboardsListPage />);

    fireEvent.click(screen.getByTestId('dashboards-tag-filter'));
    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'PROD', hidden: true }),
    );

    expect(mockSetQueryState.get('tag')).toHaveBeenCalledWith(['prod']);
  });

  it('shows an error on the favorites tab when favorites fail to load', () => {
    mockQueryState.set('tab', 'favorites');
    mockFavoritesError = true;
    mockDashboards = [makeDashboard({ id: 'a', name: 'Checkout' })];

    renderWithMantine(<DashboardsListPage />);

    expect(
      screen.getByText(
        'Failed to load dashboards. Please try refreshing the page.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('No favorite dashboards yet'),
    ).not.toBeInTheDocument();
  });

  it('waits for the current user before judging the mine tab empty', () => {
    mockQueryState.set('tab', 'mine');
    mockMe = null;
    mockMePending = true;
    mockDashboards = [
      makeDashboard({
        id: 'a',
        name: 'Checkout',
        createdBy: { email: 'me@hyperdx.io' },
      }),
    ];

    renderWithMantine(<DashboardsListPage />);

    expect(screen.getByText('Loading dashboards...')).toBeInTheDocument();
    expect(
      screen.queryByText('No dashboards created by you yet'),
    ).not.toBeInTheDocument();
  });

  describe('my groups tab', () => {
    beforeEach(() => {
      mockDashboards = [
        makeDashboard({ id: 'a', name: 'Fuel overview', tags: ['Fuel'] }),
        makeDashboard({ id: 'b', name: 'Identity', tags: ['identity'] }),
      ];
    });

    it('opens on the dashboards of the groups the user is in', () => {
      mockUserGroups = [
        userGroup('fuel', ['me']),
        userGroup('identity', ['someone-else']),
      ];

      renderWithMantine(<DashboardsListPage />);

      expect(screen.getByTestId('dashboards-tab-groups')).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(screen.getByText('Fuel overview')).toBeInTheDocument();
      expect(screen.queryByText('Identity')).not.toBeInTheDocument();
    });

    it('keeps the tab from the URL for group members', () => {
      mockQueryState.set('tab', 'all');
      mockUserGroups = [userGroup('fuel', ['me'])];

      renderWithMantine(<DashboardsListPage />);

      expect(screen.getByText('Fuel overview')).toBeInTheDocument();
      expect(screen.getByText('Identity')).toBeInTheDocument();
    });

    it('is hidden from people in no group', () => {
      mockUserGroups = [userGroup('fuel', ['someone-else'])];

      renderWithMantine(<DashboardsListPage />);

      expect(
        screen.queryByTestId('dashboards-tab-groups'),
      ).not.toBeInTheDocument();
      expect(screen.getByText('Identity')).toBeInTheDocument();
    });

    it('offers the tab while the groups load on another tab', () => {
      mockQueryState.set('tab', 'all');
      mockUserGroupsPending = true;

      renderWithMantine(<DashboardsListPage />);

      expect(screen.getByTestId('dashboards-tab-groups')).toBeInTheDocument();
      expect(screen.getByText('Identity')).toBeInTheDocument();
    });

    it('waits for the groups before picking a tab', () => {
      mockUserGroupsPending = true;

      renderWithMantine(<DashboardsListPage />);

      expect(screen.getByText('Loading dashboards...')).toBeInTheDocument();
      expect(
        screen.queryByTestId('dashboards-tab-all'),
      ).not.toBeInTheDocument();
    });

    it("explains the empty state with the group's tag", () => {
      mockUserGroups = [userGroup('payments', ['me'])];

      renderWithMantine(<DashboardsListPage />);

      expect(
        screen.getByText('No dashboards for your groups yet'),
      ).toBeInTheDocument();
      expect(
        screen.getByText('Dashboards tagged payments show up here.'),
      ).toBeInTheDocument();
    });
  });
});
