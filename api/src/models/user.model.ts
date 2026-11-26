import mongoose, { type Types } from 'mongoose';

export interface UserRecord {
  _id: Types.ObjectId;
  firebaseUid: string;
  email: string | null;
  name: string;
  photoUrl: string | null;
  homeCountry: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new mongoose.Schema<UserRecord>(
  {
    // The stable id from Firebase sign-in. Unique: one user per Google account.
    firebaseUid: { type: String, required: true, unique: true },
    email: { type: String, default: null },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    photoUrl: { type: String, default: null },
    homeCountry: { type: String, default: null, match: /^[A-Z]{2}$/ },
  },
  { timestamps: true },
);

export const UserModel = mongoose.model<UserRecord>('User', userSchema);
