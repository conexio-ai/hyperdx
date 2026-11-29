import mongoose, { Schema } from 'mongoose';

import type { ObjectId } from '.';

export interface IUserGroup {
  _id: ObjectId;
  team: ObjectId;
  name: string;
  tag: string;
  members: ObjectId[];
  createdBy?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const userGroupSchema = new Schema<IUserGroup>(
  {
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
      immutable: true,
    },
    name: { type: String, required: true },
    tag: { type: String, required: true },
    // Users removed from the team stay listed until the group is next saved;
    // reads skip them (see toUserGroups in controllers/userGroup.ts).
    members: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      immutable: true,
    },
  },
  { timestamps: true },
);

userGroupSchema.index({ team: 1, name: 1 }, { unique: true });

export default mongoose.model<IUserGroup>('UserGroup', userGroupSchema);
