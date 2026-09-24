//! Values crossing the host bridge. `HValue` is plain owned data, so it can cross threads; the
//! conversions to and from Boa values live here.

use boa_engine::{
    object::builtins::{JsArray, JsUint8Array},
    property::PropertyKey,
    Context, JsNativeError, JsObject, JsResult, JsString, JsValue,
};

/// A JSON-like value that can also carry bytes (as `Uint8Array` on the JS side). Object keys keep
/// their order, so conversions are deterministic.
#[derive(Debug, Clone, PartialEq)]
pub enum HValue {
    Null,
    Bool(bool),
    Number(f64),
    String(String),
    Bytes(Vec<u8>),
    Array(Vec<HValue>),
    Object(Vec<(String, HValue)>),
}

impl HValue {
    pub fn get(&self, key: &str) -> Option<&HValue> {
        match self {
            HValue::Object(kv) => kv.iter().find(|(k, _)| k == key).map(|(_, v)| v),
            _ => None,
        }
    }

    pub fn as_str(&self) -> Option<&str> {
        match self {
            HValue::String(s) => Some(s),
            _ => None,
        }
    }

    pub fn from_json(v: &serde_json::Value) -> Self {
        match v {
            serde_json::Value::Null => HValue::Null,
            serde_json::Value::Bool(b) => HValue::Bool(*b),
            serde_json::Value::Number(n) => HValue::Number(n.as_f64().unwrap_or(0.0)),
            serde_json::Value::String(s) => HValue::String(s.clone()),
            serde_json::Value::Array(a) => HValue::Array(a.iter().map(HValue::from_json).collect()),
            serde_json::Value::Object(o) => HValue::Object(
                o.iter()
                    .map(|(k, v)| (k.clone(), HValue::from_json(v)))
                    .collect(),
            ),
        }
    }

    /// JSON for script input and output. Bytes become lowercase hex strings.
    pub fn to_json(&self) -> serde_json::Value {
        match self {
            HValue::Null => serde_json::Value::Null,
            HValue::Bool(b) => serde_json::Value::Bool(*b),
            // Whole numbers inside the safe-integer range serialise as integers, as JSON.stringify would.
            HValue::Number(n) if n.fract() == 0.0 && n.abs() <= 9_007_199_254_740_991.0 => {
                serde_json::Value::from(*n as i64)
            }
            HValue::Number(n) => serde_json::Number::from_f64(*n)
                .map_or(serde_json::Value::Null, serde_json::Value::Number),
            HValue::String(s) => serde_json::Value::String(s.clone()),
            HValue::Bytes(b) => {
                serde_json::Value::String(b.iter().map(|x| format!("{x:02x}")).collect())
            }
            HValue::Array(a) => serde_json::Value::Array(a.iter().map(HValue::to_json).collect()),
            HValue::Object(o) => {
                serde_json::Value::Object(o.iter().map(|(k, v)| (k.clone(), v.to_json())).collect())
            }
        }
    }
}

const MAX_DEPTH: usize = 64;

pub fn to_js(v: &HValue, ctx: &mut Context) -> JsResult<JsValue> {
    Ok(match v {
        HValue::Null => JsValue::null(),
        HValue::Bool(b) => JsValue::from(*b),
        HValue::Number(n) => JsValue::from(*n),
        HValue::String(s) => JsValue::from(JsString::from(s.as_str())),
        HValue::Bytes(b) => JsUint8Array::from_iter(b.iter().copied(), ctx)?.into(),
        HValue::Array(a) => {
            let items = a
                .iter()
                .map(|x| to_js(x, ctx))
                .collect::<JsResult<Vec<_>>>()?;
            JsArray::from_iter(items, ctx).into()
        }
        HValue::Object(kv) => {
            let obj = JsObject::with_object_proto(ctx.intrinsics());
            for (k, x) in kv {
                let val = to_js(x, ctx)?;
                obj.create_data_property_or_throw(JsString::from(k.as_str()), val, ctx)?;
            }
            obj.into()
        }
    })
}

pub fn from_js(v: &JsValue, ctx: &mut Context) -> JsResult<HValue> {
    from_js_depth(v, ctx, 0)
}

fn from_js_depth(v: &JsValue, ctx: &mut Context, depth: usize) -> JsResult<HValue> {
    if depth > MAX_DEPTH {
        return Err(JsNativeError::range()
            .with_message("value nests too deeply to cross the host bridge")
            .into());
    }
    if v.is_null_or_undefined() {
        return Ok(HValue::Null);
    }
    if let Some(b) = v.as_boolean() {
        return Ok(HValue::Bool(b));
    }
    if let Some(n) = v.as_number() {
        return Ok(HValue::Number(n));
    }
    if let Some(s) = v.as_string() {
        return Ok(HValue::String(s.to_std_string_escaped()));
    }
    let Some(obj) = v.as_object() else {
        return Err(JsNativeError::typ()
            .with_message("this value cannot cross the host bridge")
            .into());
    };
    if let Ok(bytes) = JsUint8Array::from_object(obj.clone()) {
        return Ok(HValue::Bytes(bytes.to_vec(ctx)?));
    }
    if obj.is_callable() {
        return Err(JsNativeError::typ()
            .with_message("functions cannot cross the host bridge")
            .into());
    }
    if obj.is_array() {
        let arr = JsArray::from_object(obj.clone())?;
        let len = arr.length(ctx)?;
        let mut out = Vec::with_capacity(len as usize);
        for i in 0..len {
            out.push(from_js_depth(&arr.get(i, ctx)?, ctx, depth + 1)?);
        }
        return Ok(HValue::Array(out));
    }
    let mut out = Vec::new();
    for key in obj.own_property_keys(ctx)? {
        let PropertyKey::String(name) = &key else {
            if let PropertyKey::Index(i) = &key {
                let val = obj.get(key.clone(), ctx)?;
                out.push((i.get().to_string(), from_js_depth(&val, ctx, depth + 1)?));
            }
            continue;
        };
        let val = obj.get(key.clone(), ctx)?;
        if val.is_undefined() {
            continue;
        }
        out.push((
            name.to_std_string_escaped(),
            from_js_depth(&val, ctx, depth + 1)?,
        ));
    }
    Ok(HValue::Object(out))
}
