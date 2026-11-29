import mongoose from 'mongoose';

import { createVirtualUser } from '@/controllers/user';
import { getLoggedInAgent, getServer } from '@/fixtures';
import Team from '@/models/team';
import User from '@/models/user';
import UserGroup from '@/models/userGroup';

describe('user groups router', () => {
  const server = getServer();
  let agent: Awaited<ReturnType<typeof getLoggedInAgent>>['agent'];
  let team: Awaited<ReturnType<typeof getLoggedInAgent>>['team'];
  let user: Awaited<ReturnType<typeof getLoggedInAgent>>['user'];

  beforeAll(async () => {
    await server.start();
  });

  beforeEach(async () => {
    ({ agent, team, user } = await getLoggedInAgent(server));
  });

  afterEach(async () => {
    await server.clearDBs();
  });

  afterAll(async () => {
    await server.stop();
  });

  const addTeammate = (email: string) =>
    User.create({ email, name: email, team: team._id });

  it('creates, lists, updates and deletes a group', async () => {
    const teammate = await addTeammate('teammate@example.com');

    const created = await agent
      .post('/user-groups')
      .send({
        name: ' Fuel ',
        tag: 'fuel',
        memberIds: [user.id, teammate.id, teammate.id],
      })
      .expect(200);
    expect(created.body).toEqual({
      id: expect.any(String),
      name: 'Fuel',
      tag: 'fuel',
      members: [
        { id: user.id, name: user.name, email: user.email },
        { id: teammate.id, name: teammate.name, email: teammate.email },
      ],
    });

    const listed = await agent.get('/user-groups').expect(200);
    expect(listed.body).toEqual([created.body]);

    const updated = await agent
      .put(`/user-groups/${created.body.id}`)
      .send({ name: 'Fuel team', tag: 'fuel-api', memberIds: [teammate.id] })
      .expect(200);
    expect(updated.body).toMatchObject({
      id: created.body.id,
      name: 'Fuel team',
      tag: 'fuel-api',
      members: [{ id: teammate.id }],
    });

    await agent.delete(`/user-groups/${created.body.id}`).expect(204);
    expect(await UserGroup.countDocuments({})).toBe(0);
  });

  it('rejects a duplicate name', async () => {
    await agent
      .post('/user-groups')
      .send({ name: 'Fuel', tag: 'fuel', memberIds: [] })
      .expect(200);

    const res = await agent
      .post('/user-groups')
      .send({ name: 'Fuel', tag: 'other', memberIds: [] })
      .expect(409);
    expect(res.body.message).toBe('A group with this name already exists');
  });

  it('rejects members who are not people on the team', async () => {
    const otherTeam = await new Team({ name: 'Other' }).save();
    const outsider = await User.create({
      email: 'outsider@example.com',
      team: otherTeam._id,
    });
    const serviceAccount = await createVirtualUser({
      teamId: team._id,
      name: 'terraform',
      email: 'sa@service-accounts.hyperdx.invalid',
      expiresAt: null,
      createdBy: user._id,
    });

    for (const memberId of [
      outsider.id,
      serviceAccount.id,
      new mongoose.Types.ObjectId().toString(),
    ]) {
      await agent
        .post('/user-groups')
        .send({ name: 'Fuel', tag: 'fuel', memberIds: [memberId] })
        .expect(400);
    }
    expect(await UserGroup.countDocuments({})).toBe(0);
  });

  it('rejects renaming to a taken name or adding an outsider', async () => {
    await agent
      .post('/user-groups')
      .send({ name: 'Fuel', tag: 'fuel', memberIds: [] })
      .expect(200);
    const coco = await agent
      .post('/user-groups')
      .send({ name: 'Coco', tag: 'coco-api', memberIds: [] })
      .expect(200);
    const otherTeam = await new Team({ name: 'Other' }).save();
    const outsider = await User.create({
      email: 'outsider@example.com',
      team: otherTeam._id,
    });

    await agent
      .put(`/user-groups/${coco.body.id}`)
      .send({ name: 'Fuel', tag: 'coco-api', memberIds: [] })
      .expect(409);
    await agent
      .put(`/user-groups/${coco.body.id}`)
      .send({ name: 'Coco', tag: 'coco-api', memberIds: [outsider.id] })
      .expect(400);
    expect(await UserGroup.findById(coco.body.id)).toMatchObject({
      name: 'Coco',
      members: [],
    });
  });

  it('lists groups by name regardless of case', async () => {
    for (const name of ['beta', 'Alpha', 'Gamma']) {
      await agent
        .post('/user-groups')
        .send({ name, tag: name, memberIds: [] })
        .expect(200);
    }

    const listed = await agent.get('/user-groups').expect(200);
    expect(listed.body.map((g: { name: string }) => g.name)).toEqual([
      'Alpha',
      'beta',
      'Gamma',
    ]);
  });

  it('rejects an empty name or tag', async () => {
    await agent
      .post('/user-groups')
      .send({ name: '  ', tag: 'fuel', memberIds: [] })
      .expect(400);
    await agent
      .post('/user-groups')
      .send({ name: 'Fuel', tag: '', memberIds: [] })
      .expect(400);
  });

  it("does not show or change another team's groups", async () => {
    const otherTeam = await new Team({ name: 'Other' }).save();
    const theirs = await UserGroup.create({
      team: otherTeam._id,
      name: 'Theirs',
      tag: 'theirs',
    });

    expect((await agent.get('/user-groups').expect(200)).body).toEqual([]);
    await agent
      .put(`/user-groups/${theirs.id}`)
      .send({ name: 'Mine', tag: 'mine', memberIds: [] })
      .expect(404);
    await agent.delete(`/user-groups/${theirs.id}`).expect(404);
    expect(await UserGroup.findById(theirs.id)).toMatchObject({
      name: 'Theirs',
    });
  });

  it('leaves out members who have left the team', async () => {
    const teammate = await addTeammate('leaver@example.com');
    const created = await agent
      .post('/user-groups')
      .send({ name: 'Fuel', tag: 'fuel', memberIds: [user.id, teammate.id] })
      .expect(200);

    await agent.delete(`/team/member/${teammate.id}`).expect(200);

    const listed = await agent.get('/user-groups').expect(200);
    expect(listed.body).toEqual([
      { ...created.body, members: [created.body.members[0]] },
    ]);
  });
});
