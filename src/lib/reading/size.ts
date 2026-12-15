export const readingSizeKey = 'folio:reading-size'
export const readingSizes = ['small', 'medium', 'large'] as const

// 与主题初始化一起在首帧前执行，只接受固定档位。
export const readingSizeScript = `(function(){try{var s=localStorage.getItem('${readingSizeKey}');if(${JSON.stringify(readingSizes)}.includes(s))document.documentElement.dataset.readingSize=s}catch(e){}})()`
