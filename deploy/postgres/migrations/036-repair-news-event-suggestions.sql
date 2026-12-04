-- Repair suggestions serialized twice by earlier releases.
with strings as (
  select id, suggestion #>> '{}' as payload
  from private.news_event_inputs where jsonb_typeof(suggestion) = 'string'
), decoded as (
  select id, case when pg_input_is_valid(payload, 'jsonb') then payload::jsonb end as value
  from strings
)
update private.news_event_inputs as input set suggestion = decoded.value
from decoded where input.id = decoded.id and jsonb_typeof(decoded.value) = 'object';
