import mongoose from 'mongoose';

import { createTeam } from '@/controllers/team';
import { createVirtualUser } from '@/controllers/user';
import { clearDBCollections, closeDB, connectDB } from '@/fixtures';
import Team from '@/models/team';
import User from '@/models/user';
import { provisionSsoUser } from '@/utils/passport-oidc';

describe('provisionSsoUser', () => {
  beforeAll(async () => {
    await connectDB();
  });

  afterEach(async () => {
    await clearDBCollections();
  });

  afterAll(async () => {
    await closeDB();
  });

  it('bootstraps a team for the first SSO user', async () => {
    const user = await provisionSsoUser('First@Example.com', 'First User');

    expect(user?.email).toBe('first@example.com');
    expect(user?.isVirtual).toBe(false);
    const teams = await Team.find({});
    expect(teams).toHaveLength(1);
    expect(user?.team.toString()).toBe(teams[0]._id.toString());
  });

  it('joins the existing team', async () => {
    const team = await createTeam({ name: 'Existing' });

    const user = await provisionSsoUser('new@example.com', 'New User');

    expect(user?.team.toString()).toBe(team._id.toString());
    expect(await Team.countDocuments({})).toBe(1);
  });

  it('returns the existing user for the same email in any case', async () => {
    await createTeam({ name: 'Existing' });
    const first = await provisionSsoUser('same@example.com', 'Same');

    const second = await provisionSsoUser('SAME@example.com', 'Same');

    expect(second?._id.toString()).toBe(first?._id.toString());
    expect(await User.countDocuments({})).toBe(1);
  });

  it('refuses to sign in as a service account', async () => {
    const team = await createTeam({ name: 'Existing' });
    const email = 'sa-test@service-accounts.hyperdx.invalid';
    await createVirtualUser({
      teamId: team._id,
      name: 'terraform',
      email,
      accessKey: 'hashed',
      expiresAt: null,
      createdBy: new mongoose.Types.ObjectId(),
    });

    expect(await provisionSsoUser(email, 'Attacker')).toBeNull();
    expect(await User.countDocuments({})).toBe(1);
  });
});
