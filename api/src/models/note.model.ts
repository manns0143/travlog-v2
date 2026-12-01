import mongoose, { type Types } from 'mongoose';

export interface NoteItemRecord {
  _id: Types.ObjectId;
  text: string;
  done: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

export interface NoteRecord {
  _id: Types.ObjectId;
  tripId: Types.ObjectId;
  title: string;
  items: NoteItemRecord[];
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const itemSchema = new mongoose.Schema<NoteItemRecord>({
  text: { type: String, required: true, trim: true, maxlength: 200 },
  done: { type: Boolean, default: false },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdAt: { type: Date, default: () => new Date() },
});

const noteSchema = new mongoose.Schema<NoteRecord>(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true },
    title: { type: String, required: true, trim: true, maxlength: 60 },
    items: { type: [itemSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

noteSchema.index({ tripId: 1, createdAt: 1 });

export const NoteModel = mongoose.model<NoteRecord>('Note', noteSchema);
