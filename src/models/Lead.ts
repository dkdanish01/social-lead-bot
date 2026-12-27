import mongoose, { Schema, type Model, type Document } from "mongoose";

export type LeadSource = "instagram_comment";
export type LeadStatus = "new" | "replied" | "opted_out" | "failed";

export interface ILead extends Document {
  igUserId: string;
  username?: string;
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
    igUserId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    username: {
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
      enum: ["instagram_comment"],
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

const Lead: Model<ILead> =
  (mongoose.models.Lead as Model<ILead> | undefined) ??
  mongoose.model<ILead>("Lead", LeadSchema);

export default Lead;
