/** 仅用于本机浏览器验收：从返回图片匹配缺口，再执行实际拖动；生产页面不包含求解逻辑。 */
async function solvePuzzle(page) {
  await page.locator('.puzzle-piece').waitFor();
  const target = await page.evaluate(async () => {
    const background = document.querySelector('.puzzle-background'), piece = document.querySelector('.puzzle-piece');
    await Promise.all([background.decode(), piece.decode()]);
    const top = Math.round(parseFloat(piece.style.top) * 140 / 100);
    const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 140;
    const context = canvas.getContext('2d'); context.drawImage(background, 0, 0);
    const bg = context.getImageData(0, 0, 320, 140).data;
    context.clearRect(0, 0, 320, 140); context.drawImage(piece, 0, 0);
    const patch = context.getImageData(0, 0, 320, 140).data;
    let winner=0, minimum=Infinity;
    for(let x=80;x<=260;x++) {
      let error=0;
      for(let y=16;y<36;y++) for(let u=10;u<28;u++) {
        const p=(y*320+u)*4, b=((top+y)*320+x+u)*4;
        for(let c=0;c<3;c++) error+=Math.abs(bg[b+c]-patch[p+c]*140/255);
      }
      if(error<minimum){minimum=error;winner=x;}
    }
    return winner;
  });
  const slider=page.locator('#login-slide'), box=await slider.boundingBox();
  await page.mouse.move(box.x+21,box.y+box.height/2); await page.mouse.down();
  await page.mouse.move(box.x+21+(box.width-42)*target/274,box.y+box.height/2,{steps:16});
  await page.mouse.up();
  await page.locator('.puzzle-success').waitFor({timeout:10000});
}
module.exports={solvePuzzle};
