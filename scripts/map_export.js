// One vector writer for the interactive map and the Python runtime. jsPDF
// measures embedded DejaVu glyphs for both formats, independent of host fonts.
function mapVector(pins, atlas, fonts, options, format) {
  const {title,century,decade,event,bounds,detailed} = options;
  const width = 1200, height = 680, header = 84, footer = 52, page = height+header+footer;
  const paper = '#fffdf7', ink = '#143f36', sea = '#dcecef';
  const view = bounds ? mapCamera(bounds,width,height) : {...fitMapCamera(pins,width,height),width,height};
  view.dx = view.scale*mapRatio(view.lat);
  view.detailed = detailed;
  const offsetX = (width-view.width)/2, offsetY = header+(height-view.height)/2;
  const vector = format === 'svg';
  const pdf = new jspdf.jsPDF({unit:'pt',format:[width,page],orientation:'landscape',
    precision:3,compress:true,putOnlyUsedFonts:true});
  for (const [family,bytes] of Object.entries(fonts)) {
    pdf.addFileToVFS(family+'.ttf',bytes);
    pdf.addFont(family+'.ttf',family,'normal');
  }
  const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const n = v => Math.round(v*100)/100;
  const svg = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+page+
    '" width="'+width+'" height="'+page+'" font-family="DejaVu Sans, sans-serif">',
    '<title>'+escape(title)+'</title>'];
  function measure(value,size,serif=false) {
    pdf.setFont(serif ? 'DejaVuSerif' : 'DejaVuSans');
    pdf.setFontSize(size);
    return pdf.getTextWidth(value);
  }
  function rect(x,y,w,h,color) {
    if (vector) svg.push('<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'" fill="'+color+'"/>');
    else pdf.setFillColor(color).rect(x,y,w,h,'F');
  }
  function text(label,x,y,size,color,halo=false,serif=false) {
    if (vector) {
      const font = serif ? ' font-family="DejaVu Serif, Georgia, serif"' : '';
      const stroke = halo ? ' stroke="'+paper+'" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke"' : '';
      svg.push('<text x="'+n(x)+'" y="'+n(y)+'" font-size="'+size+'" fill="'+color+'"'+font+stroke+'>'+escape(label)+'</text>');
    } else {
      measure(label,size,serif);
      pdf.setTextColor(color);
      if (halo) pdf.setDrawColor(paper).setLineWidth(3.5).text(label,x,y,{renderingMode:'stroke'});
      pdf.text(label,x,y,{renderingMode:'fill'});
    }
  }
  function circle(x,y,r,color,label) {
    if (vector) {
      const title = label ? '<title>'+escape(label)+'</title>' : '';
      svg.push('<circle cx="'+n(x)+'" cy="'+n(y)+'" r="'+n(r)+'" fill="'+color+'" stroke="white" stroke-width="2">'+title+'</circle>');
    } else pdf.setFillColor(color).setDrawColor('#ffffff').setLineWidth(2).circle(x,y,r,'FD');
  }
  rect(0,0,width,page,paper);
  rect(offsetX,offsetY,view.width,view.height,sea);
  if (vector) {
    svg.push('<clipPath id="area"><rect x="'+n(offsetX)+'" y="'+n(offsetY)+'" width="'+n(view.width)+
      '" height="'+n(view.height)+'"/></clipPath><g clip-path="url(#area)">');
  } else {
    pdf.saveGraphicsState().setLineJoin('round');
    pdf.rect(offsetX,offsetY,view.width,view.height,null).clip().discardPath();
  }
  // Adapt the atlas' small set of canvas operations to vector commands.
  // Each filled layer is one even-odd path so islands and holes stay intact.
  let path, fill, dash = [], dot;
  function vertex(op,x,y) {
    const c = op === 'h' ? [] : [n(x+offsetX),n(y+offsetY)];
    path.push(vector ? (op === 'h' ? 'Z' : op.toUpperCase()+c.join(',')) : {op,c});
  }
  const ctx = {
    beginPath() { path = []; fill = null; dot = null; },
    moveTo(x,y) { vertex('m',x,y); },
    lineTo(x,y) { vertex('l',x,y); },
    closePath() { vertex('h'); },
    setLineDash(values) { dash = values; },
    arc(x,y,r) { dot = [x+offsetX,y+offsetY,r]; },
    fill() {
      if (dot) circle(...dot,this.fillStyle);
      else fill = this.fillStyle;
    },
    stroke() {
      if (dot || !path.length) return;
      if (vector) {
        const pattern = dash.length ? ' stroke-dasharray="'+dash.join(' ')+'"' : '';
        svg.push('<path fill="'+(fill || 'none')+'" fill-rule="evenodd" stroke="'+this.strokeStyle+
          '" stroke-width="'+this.lineWidth+'" stroke-linejoin="round"'+pattern+' d="'+path.join('')+'"/>');
      } else {
        pdf.setLineDashPattern(dash,0).setDrawColor(this.strokeStyle).setLineWidth(this.lineWidth).path(path);
        if (fill) pdf.setFillColor(fill).fillStrokeEvenOdd();
        else pdf.stroke();
      }
    },
    set font(value) { this.size = Number(value.match(/([\d.]+)px/)[1]); },
    measureText(label) { return {width:measure(label,this.size)}; },
    strokeText() {}, // The halo is drawn with the label.
    fillText(label,x,y) { text(label,x+offsetX,y+offsetY+this.size*.34,this.size,this.fillStyle,true); }
  };
  drawMapGeography(ctx,atlas.shapes,view);
  const layout = mapPinLayout(pins,view,'',label => measure(label,16));
  drawMapNames(ctx,atlas,view,layout.reserve,layout.labeled);
  for (const {p,x,y,r,text:caption} of layout.pins.reverse()) {
    circle(offsetX+x,offsetY+y,r,'#206750',p.label+' ('+p.count+')');
    if (caption) text(caption.label,offsetX+caption.x,offsetY+caption.y,16,ink,true);
  }
  if (vector) svg.push('</g>');
  else pdf.restoreGraphicsState();
  const total = pins.reduce((sum,p) => sum+p.count,0);
  const period = decade ? decade+'–'+(decade+9) : century === '?' ? ui('Unknown') :
    century ? (century*100-99)+'–'+(century*100) : '';
  const stats = [event && ui(eventNames[event]),period,countLabel(total,'event'),countLabel(pins.length,'pin')]
    .filter(Boolean).join('   |   ');
  const right = width-28-measure(stats,18);
  let heading = title;
  if (measure(heading,34,true) > right-54) {
    const chars = Array.from(heading).slice(0,100);
    while (chars.length && measure(chars.join('')+'…',34,true) > right-54) chars.pop();
    heading = chars.join('')+'…';
  }
  text(heading,28,54,34,ink,false,true);
  text(stats,right,50,18,ink);
  circle(34,page-26,7,'#206750',ui('Event location'));
  text(ui('Larger circles indicate more events at a location.'),52,page-21,15,ink);
  const credit = ui('Modern boundaries')+' (Natural Earth)';
  const towns = ui('Town labels adapted from')+' GeoNames (CC BY 4.0)';
  text(credit,width-28-measure(credit,14),page-(detailed ? 30 : 21),14,'#526962');
  if (detailed) {
    text(towns,width-28-measure(towns,13),page-12,13,'#526962');
    const notice = 'GeoNames https://www.geonames.org/ | CC BY 4.0 https://creativecommons.org/licenses/by/4.0/';
    if (vector) svg.push('<metadata>'+notice+'</metadata>');
    else pdf.setProperties({subject:notice});
  }
  if (vector) return [...svg,'</svg>',''].join('\n');
  pdf.setProperties({title,creator:'Genealib'});
  return new Uint8Array(pdf.output('arraybuffer'));
}
