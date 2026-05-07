import * as coda from "@codahq/packs-sdk";

export const pack = coda.newPack();

const baseUrl = "https://us.api.campaigndeputy.app";

pack.setUserAuthentication({
  type: coda.AuthenticationType.HeaderBearerToken,
  instructionsUrl: "https://us.api.campaigndeputy.app",
});

pack.addNetworkDomain("us.api.campaigndeputy.app");

const AddressSchema = coda.makeObjectSchema({
  properties: {
    deliveryLine1: {type: coda.ValueType.String},
    deliveryLine2: {type: coda.ValueType.String},
    city: {type: coda.ValueType.String},
    stateProvince: {type: coda.ValueType.String},
    postalCode: {type: coda.ValueType.String},
  },
  displayProperty: "deliveryLine1",
});

const NameSchema = coda.makeObjectSchema({
  properties: {
    givenName: {type: coda.ValueType.String},
    familyName: {type: coda.ValueType.String},
    prefix: {type: coda.ValueType.String},
    suffix: {type: coda.ValueType.String},
  },
  displayProperty: "givenName",
});

const NoteSchema = coda.makeObjectSchema({
  properties: {
    content: {type: coda.ValueType.String},
    createdOnUTC: {type: coda.ValueType.String, codaType: coda.ValueHintType.DateTime},
  },
  displayProperty: "content",
});

const PersonSchema = coda.makeObjectSchema({
  properties: {
    id: {type: coda.ValueType.String, required: true},
    legacyId: {type: coda.ValueType.Number},
    primaryEmailAddress: {type: coda.ValueType.String},
    primaryPhone: {type: coda.ValueType.String},
    occupation: {type: coda.ValueType.String},
    employer: {type: coda.ValueType.String},
    originSourceCode: {type: coda.ValueType.String},
    createOnUTC: {type: coda.ValueType.String, codaType: coda.ValueHintType.DateTime},
    fullName: {type: coda.ValueType.String},
    givenName: {type: coda.ValueType.String},
    familyName: {type: coda.ValueType.String},
    name: NameSchema,
    primaryAddress: AddressSchema,
    notes: {
      type: coda.ValueType.Array,
      items: NoteSchema,
    },
  },
  idProperty: "id",
  displayProperty: "fullName",
  featuredProperties: ["fullName", "primaryEmailAddress", "primaryPhone", "occupation", "employer"],
});

const PersonCreateMatchResponseSchema = coda.makeObjectSchema({
  properties: {
    requestId: {type: coda.ValueType.String},
    status: {type: coda.ValueType.String},
    receivedAtUtc: {type: coda.ValueType.String, codaType: coda.ValueHintType.DateTime},
  },
  displayProperty: "requestId",
});

const CustomFieldSchema = coda.makeObjectSchema({
  properties: {
    id: {type: coda.ValueType.String},
    api_id: {type: coda.ValueType.String},
    apiId: {type: coda.ValueType.String},
    fieldType: {type: coda.ValueType.String},
  },
  displayProperty: "apiId",
});

type PersonRecord = {
  id?: string;
  legacyId?: number;
  primaryEmailAddress?: string;
  primaryPhone?: string;
  occupation?: string;
  employer?: string;
  originSourceCode?: string;
  createOnUTC?: string;
  name?: {
    givenName?: string;
    familyName?: string;
    prefix?: string;
    suffix?: string;
  };
  primaryAddress?: {
    deliveryLine1?: string;
    deliveryLine2?: string;
    city?: string;
    stateProvince?: string;
    postalCode?: string;
  };
  notes?: Array<{
    content?: string;
    createdOnUTC?: string;
  }>;
};

type PeopleListResponse = {
  data?: PersonRecord[];
  metadata?: {
    lastEvaluatedKey?: string;
  };
};

type PersonItemResponse = {
  data?: PersonRecord;
};

type CustomFieldListResponse = {
  data?: Array<{
    id?: string;
    api_id?: string;
    apiId?: string;
    fieldType?: string;
  }>;
};

type PersonCreateMatchResponse = {
  requestId?: string;
  status?: string;
  receivedAtUtc?: string;
};

function toFullName(person: PersonRecord): string {
  const parts = [person.name?.prefix, person.name?.givenName, person.name?.familyName, person.name?.suffix]
    .filter(Boolean)
    .map(part => part!.trim())
    .filter(Boolean);
  return parts.join(" ") || person.primaryEmailAddress || person.id || "Unknown Person";
}

function normalizePerson(person: PersonRecord) {
  return {
    ...person,
    fullName: toFullName(person),
    givenName: person.name?.givenName,
    familyName: person.name?.familyName,
  };
}

function buildUrl(path: string, queryParams?: Record<string, string | undefined>) {
  const query = Object.entries(queryParams || {})
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value!)}`)
    .join("&");

  if (!query) {
    return `${baseUrl}${path}`;
  }

  return `${baseUrl}${path}?${query}`;
}

function parseCsv(values?: string): string[] | undefined {
  if (!values) {
    return undefined;
  }
  const items = values.split(",").map(value => value.trim()).filter(Boolean);
  return items.length ? items : undefined;
}

pack.addSyncTable({
  name: "People",
  identityName: "Person",
  schema: PersonSchema,
  formula: {
    name: "SyncPeople",
    description: "Sync Campaign Deputy people records.",
    parameters: [],
    execute: async function ([], context) {
      const response = await context.fetcher.fetch<PeopleListResponse>({
        method: "GET",
        url: buildUrl("/v1/peoples", {
          lastEvaluatedKey: context.sync.continuation?.lastEvaluatedKey,
        }),
      });

      const body = response.body;
      const result = (body.data || []).map(normalizePerson);
      const lastEvaluatedKey = body.metadata?.lastEvaluatedKey;

      return {
        result,
        continuation: lastEvaluatedKey ? {lastEvaluatedKey} : undefined,
      };
    },
  },
});

pack.addFormula({
  name: "GetPerson",
  description: "Fetch a Campaign Deputy person by ID.",
  resultType: coda.ValueType.Object,
  schema: PersonSchema,
  parameters: [
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "personId",
      description: "Campaign Deputy person ID.",
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "fields",
      description: "Optional comma-separated extra fields, for example phones,notes,contributions.",
      optional: true,
    }),
  ],
  execute: async function ([personId, fields], context) {
    const response = await context.fetcher.fetch<PersonItemResponse>({
      method: "GET",
      url: buildUrl(`/v1/people/${encodeURIComponent(personId)}`, {fields}),
    });

    if (!response.body.data) {
      throw new coda.UserVisibleError(`No person found for ID ${personId}.`);
    }

    return normalizePerson(response.body.data);
  },
});

pack.addFormula({
  name: "ListPeopleCustomFields",
  description: "List the person custom fields available in Campaign Deputy.",
  resultType: coda.ValueType.Array,
  items: CustomFieldSchema,
  parameters: [],
  execute: async function ([], context) {
    const response = await context.fetcher.fetch<CustomFieldListResponse>({
      method: "GET",
      url: `${baseUrl}/v1/people/custom-fields`,
    });

    return response.body.data || [];
  },
});

pack.addFormula({
  name: "AddPerson",
  description: "Create or update a person using Campaign Deputy POST /v1/people.",
  isAction: true,
  resultType: coda.ValueType.Object,
  schema: PersonCreateMatchResponseSchema,
  parameters: [
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "firstName",
      description: "Given name.",
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "lastName",
      description: "Family name.",
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "email",
      description: "Primary email address.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "phone",
      description: "Primary phone number.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "occupation",
      description: "Occupation.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "employer",
      description: "Employer.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "sourceCode",
      description: "Origin source code.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "tags",
      description: "Optional comma-separated tags.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "street1",
      description: "Address line 1.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "street2",
      description: "Address line 2.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "city",
      description: "City.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "stateProvince",
      description: "State or province.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "postalCode",
      description: "Postal code.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.Boolean,
      name: "matchOnEmail",
      description: "When true, attempt to match an existing person by email.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.Boolean,
      name: "autoCreateTags",
      description: "When true, create missing tags automatically.",
      optional: true,
    }),
  ],
  execute: async function (
    [
      firstName,
      lastName,
      email,
      phone,
      occupation,
      employer,
      sourceCode,
      tags,
      street1,
      street2,
      city,
      stateProvince,
      postalCode,
      matchOnEmail,
      autoCreateTags,
    ],
    context,
  ) {
    const body = {
      person: {
        name: {
          givenName: firstName,
          familyName: lastName,
        },
        primaryEmailAddress: email,
        primaryPhone: phone,
        occupation,
        employer,
        originSourceCode: sourceCode,
        tags: parseCsv(tags),
        primaryAddress: street1 || street2 || city || stateProvince || postalCode ? {
          deliveryLine1: street1,
          deliveryLine2: street2,
          city,
          stateProvince,
          postalCode,
        } : undefined,
      },
      options: {
        matchOnEmail,
        autoCreateTags,
      },
    };

    const response = await context.fetcher.fetch<PersonCreateMatchResponse>({
      method: "POST",
      url: `${baseUrl}/v1/people`,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    return response.body;
  },
});

pack.addFormula({
  name: "CreatePerson",
  description: "Add a new person record via PUT /v1/people. Returns the created Person including the assigned ID. Does not attempt to match an existing record.",
  isAction: true,
  resultType: coda.ValueType.Object,
  schema: PersonSchema,
  parameters: [
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "firstName",
      description: "Given name.",
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "lastName",
      description: "Family name.",
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "email",
      description: "Primary email address.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "phone",
      description: "Primary phone number (max 25 characters).",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "occupation",
      description: "Occupation.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "employer",
      description: "Employer.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "sourceCode",
      description: "Origin source code.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "sourceIP",
      description: "IP address of the form or action submission, used to track sign-ups and opt-ins.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "tags",
      description: "Comma-separated tags. Tags starting with \"t_\" are matched to existing Campaign Deputy tags.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "street1",
      description: "Address line 1.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "street2",
      description: "Address line 2.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "city",
      description: "City.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "stateProvince",
      description: "State or province.",
      optional: true,
    }),
    coda.makeParameter({
      type: coda.ParameterType.String,
      name: "postalCode",
      description: "Postal code.",
      optional: true,
    }),
  ],
  execute: async function (
    [firstName, lastName, email, phone, occupation, employer, sourceCode, sourceIP, tags, street1, street2, city, stateProvince, postalCode],
    context,
  ) {
    const hasAddress = street1 || street2 || city || stateProvince || postalCode;
    const requestBody = {
      name: {
        givenName: firstName,
        familyName: lastName,
      },
      primaryEmailAddress: email,
      primaryPhone: phone,
      occupation,
      employer,
      originSourceCode: sourceCode,
      sourceIP,
      tags: parseCsv(tags),
      primaryAddress: hasAddress ? {
        deliveryLine1: street1,
        deliveryLine2: street2,
        city,
        stateProvince,
        postalCode,
      } : undefined,
    };

    const response = await context.fetcher.fetch<PersonRecord>({
      method: "PUT",
      url: `${baseUrl}/v1/people`,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    return normalizePerson(response.body);
  },
});