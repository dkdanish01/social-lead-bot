import mongoose, { Schema, type Model, type Document, type Types } from "mongoose";

export type LeadSource =
  | "instagram_comment"
  | "website_form"
  | "facebook_comment"
  | "linkedin"
  | "whatsapp"
  | "manual";

export type LeadStatus = "new" | "replied" | "opted_out" | "failed";

export interface ILead extends Document {
  clientId?: Types.ObjectId;
  igUserId?: string;
  username?: string;
  fullName?: string;
  phone?: string;
  email?: string;
  pageUrl?: string;
  lastCommentText: string;
  matchedKeyword?: string;
  source: LeadSource;
  status: LeadStatus;
  whatsappLink?: string;
  errorMessage?: string;
  repliedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const LeadSchema = new Schema<ILead>(
  {
    clientId: {
      type: Schema.Types.ObjectId,
      ref: "Client",
      index: true,
    },
    igUserId: {
      type: String,
      trim: true,
    },
    username: {
      type: String,
      trim: true,
    },
    fullName: {
      type: String,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
    },
    pageUrl: {
      type: String,
      trim: true,
    },
    lastCommentText: {
      type: String,
      required: true,
    },
    matchedKeyword: {
      type: String,
      uppercase: true,
      trim: true,
    },
    source: {
      type: String,
      enum: [
        "instagram_comment",
        "website_form",
        "facebook_comment",
        "linkedin",
        "whatsapp",
        "manual",
      ],
      default: "instagram_comment",
      required: true,
    },
    status: {
      type: String,
      enum: ["new", "replied", "opted_out", "failed"],
      default: "new",
      required: true,
    },
    whatsappLink: {
      type: String,
      trim: true,
    },
    errorMessage: {
      type: String,
    },
    repliedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Unique per (clientId, igUserId) only for Instagram leads that carry an igUserId.
LeadSchema.index(
  { clientId: 1, igUserId: 1 },
  {
    unique: true,
    partialFilterExpression: { igUserId: { $type: "string" } },
    name: "clientId_1_igUserId_1",
  }
);

const Lead: Model<ILead> =
  (mongoose.models.Lead as Model<ILead> | undefined) ??
  mongoose.model<ILead>("Lead", LeadSchema);

export default Lead;
