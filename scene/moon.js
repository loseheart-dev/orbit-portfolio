// Painted in display space for the same soft glow in the gallery and on the print.
export const moonlight = /* glsl */ `
  float random(vec2 s){
    return fract(sin(dot(s,vec2(37.711,27.492)))*18426.631);
  }
  float spot(vec2 p,vec2 k){
    return exp(-dot(p*k,p*k));
  }
  float light(float x, float width){
    return exp(-x*x/(width*width));
  }
  vec3 bokeh(vec2 st,float s,float phase,float heading,float time){
    vec2 r=st*s+vec2(phase+.07*sin(heading),.21*sin(time*.5235987756+phase));
    vec2 id=floor(r);
    float a=random(id);
    float b=random(id+vec2(23.,4.));
    float c=random(id+vec2(13.,63.));
    vec2 local=fract(r)-vec2(.35+.30*c,.25+.5*b);
    local.x+=.1*sin(time*.5235987756+b*7.);
    float d=length(local);
    float amp=.53+.47*sin(2.0943951024*time+id.x*2.12+id.y*3.16);
    float rad=.011+.048*b*a;
    float glint=.42*light(d,rad)+.24*light(d,rad*3.);
    vec3 dye=mix(vec3(.37,.51,.89),vec3(1.,.61,.45),smoothstep(.1,.58,c));
    return glint*dye*amp*smoothstep(.63,.94,a)*.65;
  }
  vec3 moon(vec2 uv0, vec2 origin, float aspect, float close, float heading, float time) {
    vec2 p=(uv0-.5)*vec2(aspect,1.);
    vec2 center=vec2(.047,.12+.054*(1.-close))+origin;
    float radius=length(p-center);
    float r=radius-.32-.026*close;
    vec3 col=vec3(.029,.022,.065);
    col += vec3(.21,.27,.43)*spot(p-vec2(.188,.20),vec2(2.11,1.93));
    col += vec3(.266,.078,.064)*spot(p-vec2(-.32,-.076),vec2(2.36,2.8));
    float intensity=.54+.19*sin(atan(p.y-center.y,p.x-center.x)*4.+cos(time*.5235987756));
    col += vec3(.304,.174,.14)*intensity*(light(r,.023)*.53+light(r,.005)*.33+light(r,.0017)*.65+light(r-.009,.001)*.45);
    col += vec3(.29,.18,.10)*intensity*light(r+.022,.0012)*.4;
    col += bokeh(p,11.,15.,heading,time) + bokeh(p,17.,84.,heading,time) + bokeh(p,6.,225.,heading,time)*.47;
    col *= 1.-.42*smoothstep(.31,.76,length(p));
    col += (random(uv0*913.47)-.5)*.009;
    return col;
  }
`
