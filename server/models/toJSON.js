export function toJSONTransform(doc, ret) {
    ret.id= ret.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
}