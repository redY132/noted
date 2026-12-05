export type WorkspaceTheme = {
  interfaceFont: string; writingFont: string; fontSize: number; borderWidth: number; cornerRadius: number;
  canvas: string; paper: string; ink: string; border: string; banner: string; bannerImage: string; bannerHeight: number;
  graphNode: string; graphEdge: string; graphBackground: string; graphLabels: boolean; graphLineWidth: number;
  toolbar: 'left' | 'center' | 'right'; buttons: 'compact' | 'comfortable'; texture: 'none' | 'dots' | 'ruled';
};
export const defaultTheme: WorkspaceTheme = {
  interfaceFont:'', writingFont:'', fontSize:0, borderWidth:0, cornerRadius:0, canvas:'', paper:'', ink:'', border:'',
  banner:'', bannerImage:'', bannerHeight:80, graphNode:'', graphEdge:'', graphBackground:'', graphLabels:true, graphLineWidth:0,
  toolbar:'left', buttons:'comfortable', texture:'none',
};
const colorKeys = ['canvas','paper','ink','border','banner','graphNode','graphEdge','graphBackground'] as const;
export const fontChoices = ['System default','Segoe UI','Georgia','Cambria','Consolas','Arial','Verdana','Times New Roman'];
export function readTheme(input: unknown): WorkspaceTheme {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Choose a Noted theme.');
  const value = input as Record<string, unknown>, out = { ...defaultTheme };
  for (const key of colorKeys) {
    const color = value[key];
    if (color !== undefined && color !== '') {
      if (typeof color !== 'string' || !/^#[a-f0-9]{6}$/i.test(color)) throw Error('Invalid theme color.');
      out[key] = color;
    }
  }
  for (const key of ['interfaceFont','writingFont'] as const) {
    const font = value[key];
    if (font !== undefined && font !== '') {
      if (typeof font !== 'string' || !/^[\p{L}\p{N} ._-]{1,64}$/u.test(font)) throw Error('Invalid font family.');
      out[key] = font;
    }
  }
  for (const [key,max] of [['fontSize',48],['borderWidth',8],['cornerRadius',36],['bannerHeight',260],['graphLineWidth',12]] as const) {
    const n = value[key];
    if (n !== undefined) {
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > max) throw Error('Theme value is out of range.');
      out[key] = n;
    }
  }
  if (value.bannerImage) {
    if (typeof value.bannerImage !== 'string' || value.bannerImage.length > 1400000 ||
      !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(value.bannerImage)) throw Error('Choose a PNG, JPEG or WebP banner under 1 MB.');
    out.bannerImage = value.bannerImage;
  }
  if (typeof value.graphLabels === 'boolean') out.graphLabels = value.graphLabels;
  if (value.toolbar === 'center' || value.toolbar === 'right') out.toolbar = value.toolbar;
  if (value.buttons === 'compact') out.buttons = value.buttons;
  if (value.texture === 'dots' || value.texture === 'ruled') out.texture = value.texture;
  return out;
}
export function applyTheme(theme: WorkspaceTheme, root: HTMLElement) {
  const css: Record<string,string> = {
    '--ui-background':theme.canvas, '--ui-surface':theme.paper, '--ui-text':theme.ink, '--ui-border':theme.border,
    '--studio-interface-font':theme.interfaceFont, '--studio-writing-font':theme.writingFont,
    '--studio-ink':theme.ink, '--studio-paper':theme.paper,'--studio-canvas':theme.canvas,'--studio-border':theme.border,
    '--studio-banner':theme.banner,'--studio-banner-image':theme.bannerImage ? 'url("'+theme.bannerImage+'")' : '',
    '--studio-banner-height':theme.bannerHeight+'px','--studio-node':theme.graphNode,'--studio-edge':theme.graphEdge,
    '--studio-graph':theme.graphBackground,'--studio-toolbar':{left:'flex-start',center:'center',right:'flex-end'}[theme.toolbar],
  };
  for (const [property,key] of [['--studio-type-size','fontSize'],['--studio-border-width','borderWidth'],
    ['--studio-radius','cornerRadius'],['--studio-edge-width','graphLineWidth']] as const) css[property] = theme[key] ? theme[key]+'px' : '';
  for (const [property,value] of Object.entries(css)) {
    if (value) root.style.setProperty(property,value); else root.style.removeProperty(property);
  }
  root.dataset.studioBanner = String(Boolean(theme.banner || theme.bannerImage));
  root.dataset.studioLabels = String(theme.graphLabels);
  root.dataset.studioButtons = theme.buttons;
  root.dataset.studioTexture = theme.texture;
  for (const key of ['interfaceFont','writingFont','fontSize','borderWidth','cornerRadius','graphNode','graphEdge','graphBackground','graphLineWidth','ink','canvas','paper'] as const) {
    root.toggleAttribute('data-custom-'+key.toLowerCase(),Boolean(theme[key]));
  }
}
