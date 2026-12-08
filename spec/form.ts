type TextField = {
    type: 'text'
    value: string
}

type IntegerField = {
    type: 'integer'
    value: bigint
}

type FloatField = {
    type: 'float'
    value: number
}

type BooleanField = {
    type: 'boolean'
    value: boolean
}

type DateField = {
    type: 'date'
    value: string // yyyy-mm-dd
}

type AddressField = {
    type: 'address'
    value: {
        street: string
        city: string
        state: string
        zip?: string
        pin?: string
        country: string
    }
}

type BarcodeField = {
    type: 'barcode'
    value: string
}

type QRCodeField = {
    type: 'qrcode'
    value: string
}

type PhotoField = {
    type: 'photo'
    value: string | Uint8Array
}

type SignatureField = {
    type: 'signature'
    value: string | Uint8Array
}

type VideoField = {
    type: 'video'
    value: string | Uint8Array
}

type AudioField = {
    type: 'audio'
    value: string | Uint8Array
}

type FileField = {
    type: 'file'
    value: string | Uint8Array
}

type PDFField = {
    type: 'pdf'
    value: string | Uint8Array
}

type PasswordField = {
    type: 'password'
    value: string
}

type BytesField = {
    type: 'bytes'
    value: Uint8Array
}

type EmailField = {
    type: 'email'
    value: string
}

type URLField = {
    type: 'url'
    value: string
}

type ColorField = {
    type: 'color'
    value: string
}

type TimeField = {
    type: 'time'
    value: string // hh:mm:ss
}

type TimestampField = {
    type: 'timestamp'
    value: bigint
}

type MonthField = {
    type: 'month'
    value: bigint
}

type WeekField = {
    type: 'week'
    value: bigint
}

type RangeField = {
    type: 'range'
    value: {
        min: number | bigint
        max: number | bigint
        type : 'inclusive' | 'exclusive'
    }
}

type SearchField = {
    type: 'search'
    value: string
}

type TelField = {
    type: 'tel'
    value: string
}

type UsernameField = {
    type: 'username'
    value: string
}

type CurrencyField = {
    type: 'currency'
    value: bigint
}

type FormulaField = {
    type: 'formula'
    value: string
}

type IDField = {
    type: 'uuid'
    value: string
}

type ReferOneField = {
    type: 'refer_one'
    value: PrimitiveField['value']
}

type ReferManyField = {
    type: 'refer_many'
    value: PrimitiveField['value'][]
}

type PrimitiveField = |
    IDField |
    TextField |
    IntegerField |
    FloatField |
    BooleanField |
    DateField |
    AddressField |
    BarcodeField |
    QRCodeField |
    PhotoField |
    SignatureField |
    VideoField |
    AudioField |
    FileField |
    PDFField |
    PasswordField |
    BytesField |
    EmailField |
    URLField |
    ColorField |
    TimeField |
    TimestampField |
    MonthField |
    WeekField |
    RangeField |
    SearchField |
    TelField |
    UsernameField |
    FormulaField |
    CurrencyField // Add more field types considering different business use cases.

type AtomicField = PrimitiveField | StructField | ReferOneField | ReferManyField

type Field = AtomicField | ListField

type FieldNode = {
    prev?: FieldNode
    next?: FieldNode
    fieldType: Field
}

type FieldsContainer = {
    fieldsByKey: Record<string, FieldNode>
    fieldsLinkedList: {
        head?: FieldNode
        tail?: FieldNode
    }
}

type AtomicNonStructValue = PrimitiveField['value'] | ReferOneField['value'] | ReferManyField['value']

type FieldValue =
    | AtomicNonStructValue
    | StructValue
    | FieldValue[]

interface StructValue {
    [key: string]: FieldValue
}

type StructField = {
    type: 'struct'
    fields: FieldsContainer
    value: StructValue
}

interface ListField<T extends Field = Field> {
    type: 'list'
    itemType: T
    value: FieldValue[]
}

type Form = {
    fields: FieldsContainer
}