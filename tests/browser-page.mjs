// A disconnected Windows graphics process can leave newPage pending indefinitely.
export async function newTestPage(context) {
  let deadline;
  try {
    const page=await Promise.race([
      context.newPage(),
      new Promise((_,reject)=>{
        deadline=setTimeout(()=>reject(new Error("Isolated browser could not create a page within 20 seconds.")),20_000);
      })
    ]);
    page.setDefaultTimeout(20_000);
    return page;
  } finally {
    clearTimeout(deadline);
  }
}
