'use strict';

const { BoardLabError } = require('./util');

const collectTemplateNodes = (node, out = new Map()) => {
  if (!node) return out;
  if (node.id) out.set(node.id, node);
  for (const child of node.children || []) collectTemplateNodes(child, out);
  return out;
};

const propValue = (def, provided, name) => {
  if (provided !== undefined) return provided;
  if (def && Object.prototype.hasOwnProperty.call(def, 'default')) return def.default;
  throw new BoardLabError(
    'VALIDATION_ERROR',
    `Falta la prop obligatoria "${name}" del componente.`
  );
};

const resolveProps = (template, props = {}) => {
  const defs = template.props || {};
  const resolved = {};
  for (const [name, def] of Object.entries(defs)) {
    resolved[name] = propValue(def, props[name], name);
    const type = def?.type;
    if (type === 'number' && typeof resolved[name] !== 'number') {
      throw new BoardLabError('VALIDATION_ERROR', `La prop "${name}" debe ser number.`);
    }
    if (type === 'boolean' && typeof resolved[name] !== 'boolean') {
      throw new BoardLabError('VALIDATION_ERROR', `La prop "${name}" debe ser boolean.`);
    }
    if ((type === 'string' || type === 'token') && typeof resolved[name] !== 'string') {
      throw new BoardLabError('VALIDATION_ERROR', `La prop "${name}" debe ser string.`);
    }
  }
  for (const name of Object.keys(props)) {
    if (!Object.prototype.hasOwnProperty.call(defs, name)) {
      throw new BoardLabError('VALIDATION_ERROR', `Prop desconocida: ${name}`);
    }
  }
  return resolved;
};

const interpolate = (value, props) => {
  if (typeof value !== 'string') return value;
  return value.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, name) => {
    if (Object.prototype.hasOwnProperty.call(props, name)) return String(props[name]);
    return match;
  });
};

const applyTemplate = (node, props, overrides, pathPrefix = '') => {
  if (!node || typeof node !== 'object') return node;
  const copy = JSON.parse(JSON.stringify(node));
  const override = overrides && overrides[copy.id] ? overrides[copy.id] : null;

  if (copy.type === 'text') {
    if (typeof copy.prop === 'string' && Object.prototype.hasOwnProperty.call(props, copy.prop)) {
      copy.text = String(props[copy.prop]);
      delete copy.prop;
    } else if (typeof copy.text === 'string') {
      copy.text = interpolate(copy.text, props);
    }
  } else if (typeof copy.text === 'string') {
    copy.text = interpolate(copy.text, props);
  }

  if (copy.style && typeof copy.style === 'object') {
    for (const [key, value] of Object.entries(copy.style)) {
      if (typeof value === 'string') copy.style[key] = interpolate(value, props);
    }
  }

  if (override) {
    if (override.text !== undefined && copy.type === 'text') {
      copy.text = String(override.text);
    }
    if (override.style && typeof override.style === 'object') {
      copy.style = { ...(copy.style || {}), ...override.style };
    }
    if (override.props && typeof override.props === 'object') {
      for (const [key, value] of Object.entries(override.props)) {
        copy[key] = value;
      }
    }
  }

  if (Array.isArray(copy.children)) {
    copy.children = copy.children.map((child) =>
      applyTemplate(child, props, overrides, `${pathPrefix}${copy.id}/`)
    );
  }
  return copy;
};

const resolveComponentNode = (node, components = {}) => {
  const template = components[node.component];
  if (!template) {
    throw new BoardLabError(
      'VALIDATION_ERROR',
      `Componente desconocido: ${node.component}`
    );
  }
  const resolvedProps = resolveProps(template, node.props || {});
  const overrides = node.overrides || {};
  const templateNodes = collectTemplateNodes(template.root);
  for (const key of Object.keys(overrides)) {
    if (!templateNodes.has(key)) {
      throw new BoardLabError(
        'VALIDATION_ERROR',
        `Override de nodo inexistente "${key}" en ${node.component}.`
      );
    }
  }
  const root = applyTemplate(template.root, resolvedProps, overrides);
  const width = node.w ?? root.w ?? 100;
  const height = node.h ?? root.h ?? 40;
  return {
    id: node.id,
    name: node.name || template.id || node.component,
    type: 'component',
    component: node.component,
    x: node.x ?? 0,
    y: node.y ?? 0,
    w: width,
    h: height,
    style: { ...(root.style || {}), ...(node.style || {}) },
    props: resolvedProps,
    overrides,
    children: root.children || [],
  };
};

const validateComponentNode = (node, components = {}) => {
  const template = components[node.component];
  if (!template) {
    throw new BoardLabError('VALIDATION_ERROR', `Componente desconocido: ${node.component}`);
  }
  if (!template.root || template.root.type !== 'frame') {
    throw new BoardLabError(
      'VALIDATION_ERROR',
      `La plantilla ${node.component} necesita un root frame.`
    );
  }
  resolveProps(template, node.props || {});
  const templateNodes = collectTemplateNodes(template.root);
  const overrides = node.overrides || {};
  for (const key of Object.keys(overrides)) {
    if (!templateNodes.has(key)) {
      throw new BoardLabError(
        'VALIDATION_ERROR',
        `Override de nodo inexistente "${key}" en ${node.component}.`
      );
    }
    const override = overrides[key];
    if (override && override.text !== undefined) {
      const target = templateNodes.get(key);
      if (target && target.type !== 'text') {
        throw new BoardLabError(
          'VALIDATION_ERROR',
          `El override de texto "${key}" apunta a un nodo ${target.type}.`
        );
      }
    }
  }
  return template;
};

module.exports = {
  collectTemplateNodes,
  resolveProps,
  resolveComponentNode,
  validateComponentNode,
  applyTemplate,
};
