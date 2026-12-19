package jp.ac.tohoku.qse.takahashi.AtcSimulator.config;

import java.lang.reflect.RecordComponent;
import java.util.Iterator;

import org.springframework.stereotype.Component;

import io.swagger.v3.core.converter.AnnotatedType;
import io.swagger.v3.core.converter.ModelConverter;
import io.swagger.v3.core.converter.ModelConverterContext;
import io.swagger.v3.core.util.Json;
import io.swagger.v3.oas.models.media.Schema;

/** Primitive record components are always serialized, so the generated Frontend types must not make them optional. */
@Component
class OpenApiRequiredFieldsConverter implements ModelConverter {

    @Override
    public Schema<?> resolve(
            AnnotatedType type, ModelConverterContext context, Iterator<ModelConverter> chain) {
        Schema<?> schema = chain.hasNext() ? chain.next().resolve(type, context, chain) : null;
        Schema<?> target = definition(schema, context);
        if (target == null || target.getProperties() == null) {
            return schema;
        }
        Class<?> raw = Json.mapper().constructType(type.getType()).getRawClass();
        if (!raw.isRecord()) {
            return schema;
        }
        for (RecordComponent component : raw.getRecordComponents()) {
            String name = component.getName();
            boolean alreadyRequired = target.getRequired() != null && target.getRequired().contains(name);
            if (component.getType().isPrimitive() && target.getProperties().containsKey(name) && !alreadyRequired) {
                target.addRequiredItem(name);
            }
        }
        return schema;
    }

    private static Schema<?> definition(Schema<?> schema, ModelConverterContext context) {
        if (schema == null || schema.get$ref() == null) {
            return schema;
        }
        String ref = schema.get$ref();
        return context.getDefinedModels().get(ref.substring(ref.lastIndexOf('/') + 1));
    }
}
