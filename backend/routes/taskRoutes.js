const router = require('express').Router(); 
const controller = require('../controllers/taskController');
 const auth = require('../middleware/authMiddleware'); 
 const upload = require('../middleware/uploadMiddleware');
  router.use(auth);
   router.route('/').get(controller.list).post(upload.array('attachments', 3), controller.create);
    router.route('/:id').get(controller.getOne).patch(upload.array('attachments', 3), controller.update).delete(controller.remove); 
    module.exports = router;
