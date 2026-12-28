import mongoose, { Schema, type Model, type Document, type Types } from "mongoose";

export type WebhookEventStatus = "processing" | "processed" | "ignored" | "failed";
export type WebhookChannel = "instagram" | "website" | "facebook" | "linkedin" | "whatsapp";

export interface IWebhookEvent extends Document {
  clientId?: Types.ObjectId;
  channel: WebhookChannel;
  eventId: string;
  eventType: string;
  status: WebhookEventStatus;
  rawSummary: string;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WebhookEventSchema = new Schema<IWebhookEvent>(
  {
    clientId: {
      type: Schema.Types.ObjectId,
      ref: "Client",
      index: true,
    },
    channel: {
      type: String,
      enum: ["instagram", "website", "facebook", "linkedin", "whatsapp"],
      default: "instagram",
      required: true,
    },
    eventId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["processing", "processed", "ignored", "failed"],
      default: "processing",
      required: true,
    },
    rawSummary: {
      type: String,
      required: true,
    },
    errorMessage: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

const WebhookEvent: Model<IWebhookEvent> =
  (mongoose.models.WebhookEvent as Model<IWebhookEvent> | undefined) ??
  mongoose.model<IWebhookEvent>("WebhookEvent", WebhookEventSchema);

export default WebhookEvent;
