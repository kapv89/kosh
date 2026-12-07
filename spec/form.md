# Form prompts

### Fields

According to the deepest reasoning you can do, give me a thorough markdown report of the `$.form.field-types` that should be supported.

#### `$.form.field-types`

```ts

type PrimitiveFieldType = TextField | IntegerField | DoubleField | PhoneNumberField | AddressField // and so on

type StructFieldType = { [key]}

```