const control=document.getElementById('groundhog-measure');
function show(value){
  control.value=['0','1','2','3'].includes(value)?value:'all';
  for(const cell of document.querySelectorAll('[data-measure]'))cell.hidden=control.value!=='all'&&cell.dataset.measure!==control.value;
}
show(new URLSearchParams(location.search).get('measure'));
control.addEventListener('change',()=>{
  show(control.value);
  const url=new URL(location.href);
  if(control.value==='all')url.searchParams.delete('measure');else url.searchParams.set('measure',control.value);
  history.replaceState(null,'',url);
});
