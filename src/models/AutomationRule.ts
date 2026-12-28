import mongoose, { Schema, type Model, type Document, type Types } from "mongoose";

export interface IAutomationRule extends Document {
  clientId?: Types.ObjectId;
  keyword: string;
  replyMessage: string;
  publicReplyText?: string;
  whatsappNumber: string;
  whatsappPrefillText: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AutomationRuleSchema = new Schema<IAutomationRule>(
  {
    clientId: {
      type: Schema.Types.ObjectId,
      ref: "Client",
      index: true,
    },
    keyword: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    replyMessage: {
      type: String,
      required: true,
    },
    publicReplyText: {
      type: String,
      trim: true,
    },
    whatsappNumber: {
      type: String,
      required: true,
      trim: true,
    },
    whatsappPrefillText: {
      type: String,
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Each client can independently define its own PRICE / INFO / DEMO rules.
AutomationRuleSchema.index(
  { clientId: 1, keyword: 1 },
  {
    unique: true,
    name: "clientId_1_keyword_1",
  }
);

const AutomationRule: Model<IAutomationRule> =
  (mongoose.models.AutomationRule as Model<IAutomationRule> | undefined) ??
  mongoose.model<IAutomationRule>("AutomationRule", AutomationRuleSchema);

export default AutomationRule;
