// Convert Mongo _id to id and remove __v from JSON responses.
export const toJSON = {
  versionKey: false,
  transform: (_doc: unknown, ret: any) => {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
};
