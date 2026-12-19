import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ _id: false })
export class InvoiceItem {
  @Prop({ required: true }) description: string;
  /** Whole EGP, before VAT. */
  @Prop({ required: true }) amount: number;
}
const InvoiceItemSchema = SchemaFactory.createForClass(InvoiceItem);

@Schema({ timestamps: true })
export class Invoice {
  /** INV-2026-0001 */
  @Prop({ required: true, unique: true }) number: string;
  /** One invoice per payment: this is what makes creating it twice harmless. */
  @Prop({ required: true, unique: true }) paymentId: string;
  @Prop({ required: true, index: true }) bookingId: string;
  @Prop({ required: true, index: true }) customerId: string;
  @Prop({ type: [InvoiceItemSchema], required: true }) items: InvoiceItem[];
  @Prop({ required: true }) subtotal: number;
  @Prop({ required: true }) vat: number;
  @Prop({ required: true }) total: number;
  @Prop({ required: true, default: () => new Date() }) issuedAt: Date;
  @Prop() refundedAt?: Date;
}

export type InvoiceDocument = HydratedDocument<Invoice>;
export const InvoiceSchema = SchemaFactory.createForClass(Invoice);
