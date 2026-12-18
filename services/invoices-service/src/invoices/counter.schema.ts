import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** Hands out invoice numbers, one counter per year. */
@Schema()
export class Counter {
  @Prop({ required: true, unique: true }) key: string;
  @Prop({ default: 0 }) value: number;
}
export const CounterSchema = SchemaFactory.createForClass(Counter);
