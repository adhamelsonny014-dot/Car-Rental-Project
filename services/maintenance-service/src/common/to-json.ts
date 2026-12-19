/** JSON output of every Mongoose document: `id` instead of `_id`, no `__v`. */
export const toJSON = {
  versionKey: false,
  transform: (_doc: unknown, ret: any) => {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
};
