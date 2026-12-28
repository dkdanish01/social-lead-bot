import mongoose, { Schema, type Model, type Document } from "mongoose";

export interface IClient extends Document {
  name: string;
  slug: string;
  niche?: string;
  brandTone?: string;
  offerSummary?: string;
  whatsappNumber: string;
  igAccountId?: string;
  facebookPageId?: string;
  linkedinOrgId?: string;
  websiteUrl?: string;
  websiteLeadKey: string;
  alertTelegramChatId?: string;
  isActive: boolean;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ClientSchema = new Schema<IClient>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    niche: {
      type: String,
      trim: true,
    },
    brandTone: {
      type: String,
      trim: true,
    },
    offerSummary: {
      type: String,
      trim: true,
    },
    whatsappNumber: {
      type: String,
      required: true,
      trim: true,
    },
    igAccountId: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },
    facebookPageId: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },
    linkedinOrgId: {
      type: String,
      trim: true,
    },
    websiteUrl: {
      type: String,
      trim: true,
    },
    websiteLeadKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    alertTelegramChatId: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

const Client: Model<IClient> =
  (mongoose.models.Client as Model<IClient> | undefined) ??
  mongoose.model<IClient>("Client", ClientSchema);

export default Client;
