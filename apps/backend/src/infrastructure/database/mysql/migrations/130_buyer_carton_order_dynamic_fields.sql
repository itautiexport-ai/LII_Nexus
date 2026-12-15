-- Ensure BUYER ORDER TO CARTON ORDER uses dynamic form_fields (Company Name, Alias Name + any existing custom fields)
UPDATE fms_managers
SET form_fields = JSON_MERGE_PRESERVE(
  JSON_ARRAY(
    JSON_OBJECT(
      'name', 'companyName',
      'label', 'Company Name',
      'type', 'dropdown',
      'required', CAST(FALSE AS JSON),
      'options', JSON_ARRAY('LII', 'LIE')
    ),
    JSON_OBJECT(
      'name', 'aliasName',
      'label', 'Alias Name',
      'type', 'text',
      'required', CAST(FALSE AS JSON),
      'placeholder', 'Enter Alias Name (Optional)'
    )
  ),
  COALESCE(form_fields, JSON_ARRAY())
)
WHERE LOWER(TRIM(name)) = 'buyer order to carton order'
  AND (
    form_fields IS NULL
    OR (
      NOT JSON_CONTAINS(JSON_EXTRACT(form_fields, '$[*].name'), '"companyName"')
      AND NOT JSON_CONTAINS(JSON_EXTRACT(form_fields, '$[*].name'), '"company_name"')
    )
  );
