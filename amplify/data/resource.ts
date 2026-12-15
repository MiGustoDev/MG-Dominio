import { a, defineData, type ClientSchema } from "@aws-amplify/backend";

const schema = a.schema({
  DashboardRecord: a
    .model({
      id: a.id().required(),
      store: a.string().required(),
      month: a.string().required(),
      week: a.string().required(),
      section: a.string().required(),
      data: a.string().required(),
      updatedAt: a.string().required(),
    })
    .identifier(["id"])
    .secondaryIndexes((index) => [index("store").sortKeys(["month"])])
    .authorization((allow) => [allow.publicApiKey()]),

  ProductPrice: a
    .model({
      id: a.id().required(),
      productKey: a.string().required(),
      productName: a.string().required(),
      priceType: a.string().required(),
      calculationType: a.string().required(),
      basePrice: a.float().required(),
      presentationQuantity: a.float().required(),
      updatedAt: a.string().required(),
    })
    .identifier(["id"])
    .authorization((allow) => [allow.publicApiKey()]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "apiKey",
    apiKeyAuthorizationMode: {
      expiresInDays: 365,
    },
  },
});
